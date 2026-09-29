import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:pcpe_scanner_app/api_service.dart';
import 'package:pcpe_scanner_app/main.dart';

class InspectionServer {
  String status = 'Assigned';
  bool fail = false;
  bool rejectStart = false;
  int starts = 0;
  int reads = 0;
  final posts = <String>[];
  Completer<void>? loading;
  late final api = ApiService(
    client: MockClient((request) async {
      if (loading != null) await loading!.future;
      final action = request.method == 'POST'
          ? jsonDecode(request.body)['action'] as String
          : request.url.queryParameters['action'];
      if (request.method == 'POST') posts.add(action!);
      if (fail) {
        return http.Response(
          jsonEncode({'message': 'Server unavailable'}),
          503,
        );
      }
      dynamic result;
      switch (action) {
        case 'start':
          starts++;
          if (rejectStart) {
            return http.Response(
              jsonEncode({'message': 'Assignment is closed'}),
              409,
            );
          }
          status = 'In Progress';
          result = {'success': true};
        case 'assignments':
          result = {
            'assignments': [
              assignment,
              {
                'inspection_assignment_id': 2,
                'asset_name': 'Office printer',
                'status': 'In Progress',
                'property_number': 'PR-2',
              },
              {
                'inspection_assignment_id': 3,
                'asset_name': 'Completed laptop',
                'status': 'Completed',
              },
            ],
          };
        case 'history':
          result = {
            'records': [
              {
                'inspection_id': 7,
                'inspection_assignment_id': 3,
                'asset_name': 'Completed laptop',
                'property_number': 'PR-3',
                'inspection_date': '2026-09-27',
                'observed_condition_label': 'Good',
                'observed_location': 'Room 4',
                'findings': 'All components working.',
                'inspection_status': 'Verified',
                'identity_verified': 1,
                'location_verified': 0,
                'condition_verified': true,
              },
            ],
          };
        case 'detail':
          result = {
            'assignment': assignment,
            'asset': {
              'asset_name': 'Assigned monitor',
              'property_number': 'PR-1',
              'current_location': 'Room 1',
              'condition_rate_id': 2,
            },
            'conditions': [
              {'condition_rate_id': 2, 'condition_label': 'Good'},
            ],
          };
        default:
          reads++;
          result = {
            'stats': {'pending': 1, 'in_progress': 1, 'completed': 7},
          };
      }
      return http.Response(jsonEncode(result), 200);
    }),
  );

  Map<String, dynamic> get assignment => {
    'inspection_assignment_id': 1,
    'asset_name': 'Assigned monitor',
    'property_number': 'PR-1',
    'current_location': 'Room 1',
    'reason_for_inspection': 'Verify screen condition',
    'status': status,
  };
}

Future<void> mountInspector(
  WidgetTester tester,
  InspectionServer server, {
  bool settle = true,
  bool compact = false,
}) async {
  if (compact) {
    tester.view.physicalSize = const Size(320, 700);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
  }
  addTearDown(server.api.close);
  await tester.pumpWidget(
    MaterialApp(
      builder: (context, child) => MediaQuery(
        data: MediaQuery.of(
          context,
        ).copyWith(textScaler: TextScaler.linear(compact ? 1.5 : 1)),
        child: child!,
      ),
      home: InspectorHomeScreen(
        user: const {'first_name': 'Ana', 'last_name': 'Cruz'},
        api: server.api,
      ),
    ),
  );
  if (settle) await tester.pumpAndSettle();
}

Future<void> reveal(WidgetTester tester, Finder finder) async {
  await tester.scrollUntilVisible(
    finder,
    250,
    scrollable: find
        .byWidgetPredicate(
          (widget) =>
              widget is Scrollable &&
              widget.axisDirection == AxisDirection.down,
        )
        .last,
  );
  await tester.pumpAndSettle();
}

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  testWidgets(
    'submission review shows findings without sending until confirmed',
    (tester) async {
      final server = InspectionServer();
      addTearDown(server.api.close);
      await tester.pumpWidget(
        MaterialApp(
          home: InspectorInspectionScreen(
            api: server.api,
            detail: {
              'assignment': {...server.assignment, 'status': 'In Progress'},
              'asset': {
                'asset_name': 'New monitor',
                'registration_status': 'Pending Inspection',
                'condition_rate_id': 2,
                'current_location': 'Room 1',
              },
              'conditions': [
                {'condition_rate_id': 2, 'condition_label': 'Good'},
              ],
            },
          ),
        ),
      );
      await tester.pumpAndSettle();
      final findings = find.byWidgetPredicate(
        (widget) =>
            widget is TextField && widget.decoration?.labelText == 'Findings',
      );
      final remarks = find.byWidgetPredicate(
        (widget) =>
            widget is TextField && widget.decoration?.labelText == 'Remarks',
      );
      await reveal(tester, findings);
      await tester.enterText(findings, 'Screen is intact.');
      await reveal(tester, remarks);
      await tester.enterText(remarks, 'Location needs confirmation.');
      await reveal(tester, find.text('Review inspection'));
      await tester.tap(find.text('Review inspection'));
      await tester.pumpAndSettle();
      final dialog = find.byType(AlertDialog);
      expect(dialog, findsOneWidget);
      expect(
        find.descendant(of: dialog, matching: find.text('Screen is intact.')),
        findsOneWidget,
      );
      expect(
        find.descendant(
          of: dialog,
          matching: find.text('Location needs confirmation.'),
        ),
        findsOneWidget,
      );
      expect(
        find.textContaining('This result will include exceptions.'),
        findsOneWidget,
      );
      expect(server.posts, isEmpty);
      await tester.tap(find.text('Back to editing'));
      await tester.pumpAndSettle();
      expect(dialog, findsNothing);
      expect(
        tester.widget<TextField>(findings).controller!.text,
        'Screen is intact.',
      );
      expect(server.posts, isEmpty);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('loading has no fabricated counts or empty state', (
    tester,
  ) async {
    final server = InspectionServer()..loading = Completer<void>();
    await mountInspector(tester, server, settle: false);
    expect(find.byType(LinearProgressIndicator), findsOneWidget);
    expect(find.text('Pending 0'), findsNothing);
    expect(find.text('No inspections waiting'), findsNothing);
    server.loading!.complete();
    await tester.pumpAndSettle();
    expect(find.text('Hello, Ana Cruz'), findsOneWidget);
    expect(find.text('Completed 7'), findsOneWidget);
  });

  testWidgets(
    'summary opens filtered Work and excludes completed assignments',
    (tester) async {
      await mountInspector(tester, InspectionServer(), compact: true);
      await tester.tap(find.text('Pending 1'));
      await tester.pumpAndSettle();
      expect(find.text('Assigned work'), findsOneWidget);
      expect(find.text('Assigned monitor'), findsOneWidget);
      expect(find.text('Office printer'), findsNothing);
      expect(find.text('Completed laptop'), findsNothing);
      await tester.tap(find.text('In progress'));
      await tester.pumpAndSettle();
      expect(find.text('Office printer'), findsOneWidget);
      expect(find.text('Assigned monitor'), findsNothing);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'review does not start; explicit Start opens form and return reloads Home',
    (tester) async {
      final server = InspectionServer();
      await mountInspector(tester, server);
      await tester.tap(find.text('Pending 1'));
      await tester.pumpAndSettle();
      await reveal(tester, find.text('Review assignment'));
      await tester.tap(find.text('Review assignment'));
      await tester.pumpAndSettle();
      expect(server.starts, 0);
      expect(find.byType(InspectorInspectionScreen), findsNothing);
      await reveal(tester, find.text('Start inspection'));
      await tester.tap(find.text('Start inspection'));
      await tester.pumpAndSettle();
      expect(server.starts, 1);
      expect(find.byType(InspectorInspectionScreen), findsOneWidget);
      expect(find.text('1. Verify asset'), findsOneWidget);
      await tester.pageBack();
      await tester.pumpAndSettle();
      expect(server.reads, 2);
      expect(find.text('Assigned work'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('continuing in progress work does not start it again', (
    tester,
  ) async {
    final server = InspectionServer()..status = 'In Progress';
    await mountInspector(tester, server);
    await reveal(tester, find.text('Review assignment').first);
    await tester.tap(find.text('Review assignment').first);
    await tester.pumpAndSettle();
    await reveal(tester, find.text('Continue inspection'));
    await tester.tap(find.text('Continue inspection'));
    await tester.pumpAndSettle();
    expect(server.starts, 0);
    expect(find.byType(InspectorInspectionScreen), findsOneWidget);
    await tester.pageBack();
    await tester.pumpAndSettle();
  });

  testWidgets('closed assignment rejection never opens an editable form', (
    tester,
  ) async {
    final server = InspectionServer()..rejectStart = true;
    await mountInspector(tester, server);
    await reveal(tester, find.text('Review assignment').first);
    await tester.tap(find.text('Review assignment').first);
    await tester.pumpAndSettle();
    await reveal(tester, find.text('Start inspection'));
    await tester.tap(find.text('Start inspection'));
    await tester.pumpAndSettle();
    expect(find.text('Assignment is closed'), findsOneWidget);
    expect(find.byType(InspectorInspectionScreen), findsNothing);
  });

  testWidgets('history displays saved findings read-only on narrow screens', (
    tester,
  ) async {
    final server = InspectionServer();
    await mountInspector(tester, server, compact: true);
    await tester.tap(find.text('Completed 7'));
    await tester.pumpAndSettle();
    await reveal(tester, find.text('View result'));
    await tester.tap(find.text('View result'));
    await tester.pumpAndSettle();
    expect(find.text('Saved result · Read-only'), findsOneWidget);
    await reveal(tester, find.text('All components working.'));
    expect(find.text('Not verified'), findsOneWidget);
    expect(find.byType(TextField), findsNothing);
    expect(find.text('Start inspection'), findsNothing);
    expect(find.text('Submit'), findsNothing);
    expect(server.posts, isEmpty);
    expect(tester.takeException(), isNull);
  });

  testWidgets('failed load shows retry instead of a misleading empty state', (
    tester,
  ) async {
    final server = InspectionServer()..fail = true;
    await mountInspector(tester, server);
    expect(find.text('Server unavailable'), findsOneWidget);
    expect(find.text('No inspections waiting'), findsNothing);
    server.fail = false;
    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();
    expect(find.text('Completed 7'), findsOneWidget);
    expect(find.text('Server unavailable'), findsNothing);
  });
}
