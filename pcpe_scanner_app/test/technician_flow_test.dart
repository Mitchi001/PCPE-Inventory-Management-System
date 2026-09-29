import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:pcpe_scanner_app/api_service.dart';
import 'package:pcpe_scanner_app/main.dart';

Map<String, dynamic> job(int id, String name, String status) => {
  'maintenance_log_id': id,
  'asset_id': id + 10,
  'asset_name': name,
  'property_number': 'PR-$id',
  'maintenance_status': status,
  'maintenance_date': '2026-07-01',
  'fault_type': 'Check power supply',
};

class MaintenanceServer {
  bool fail = false;
  bool mismatch = false;
  bool rejectStart = false;
  String status = 'scheduled';
  Completer<void>? loading;
  final requests = <Map<String, dynamic>>[];
  late final api = ApiService(
    client: MockClient((request) async {
      if (loading != null) await loading!.future;
      if (fail) {
        return http.Response(
          jsonEncode({'message': 'Connection unavailable'}),
          503,
        );
      }
      if (request.method == 'GET') {
        return http.Response(
          jsonEncode({
            'maintenance_logs': [
              job(1, 'Printer', status),
              job(2, 'Laptop', 'ongoing'),
              {
                ...job(3, 'Desktop', 'resolved'),
                'work_done': 'Cleaned fan.',
                'resolved_at': '2026-07-20',
              },
              {
                ...job(4, 'Old monitor', 'beyond_repair'),
                'work_done': 'Panel cannot be repaired.',
                'resulting_condition_label': 'Unserviceable',
              },
            ],
          }),
          200,
        );
      }
      final body = Map<String, dynamic>.from(jsonDecode(request.body));
      requests.add(body);
      switch (body['action']) {
        case 'verify_maintenance_asset_scan':
          return http.Response(
            jsonEncode({
              'matched': !mismatch,
              'message': mismatch
                  ? 'The scanned asset does not match this repair request.'
                  : 'Asset verified.',
              'asset': {'asset_id': 11},
              'maintenance_log': job(1, 'Printer', status),
              'can_start': status == 'scheduled',
              'can_resolve': status == 'ongoing',
              'can_create_maintenance': mismatch,
            }),
            200,
          );
        case 'preview_maintenance_asset_scan':
          return http.Response(
            jsonEncode({
              'matched': true,
              'asset': {'asset_id': 11, 'asset_name': 'Printer'},
            }),
            200,
          );
        case 'update_maintenance_status':
          if (rejectStart) {
            return http.Response(
              jsonEncode({'message': 'This job is no longer assigned to you.'}),
              409,
            );
          }
          status = 'ongoing';
        case 'resolve_maintenance_log':
          status = body['maintenance_status'] as String;
      }
      return http.Response(jsonEncode({'success': true}), 200);
    }),
  );
}

Future<void> mount(
  WidgetTester tester,
  Widget screen, {
  bool compact = false,
  bool settle = true,
}) async {
  if (compact) {
    tester.view.physicalSize = const Size(320, 700);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
  }
  await tester.pumpWidget(
    MaterialApp(
      builder: (context, child) => MediaQuery(
        data: MediaQuery.of(
          context,
        ).copyWith(textScaler: TextScaler.linear(compact ? 1.5 : 1)),
        child: child!,
      ),
      home: screen,
    ),
  );
  if (settle) await tester.pumpAndSettle();
}

Future<void> reveal(WidgetTester tester, Finder finder) async {
  final scrollable = find
      .descendant(
        of: find.byType(ListView).last,
        matching: find.byType(Scrollable),
      )
      .first;
  tester.state<ScrollableState>(scrollable).position.jumpTo(0);
  await tester.pump();
  await tester.scrollUntilVisible(finder, 220, scrollable: scrollable);
  await tester.pumpAndSettle();
}

Future<void> scan(WidgetTester tester, String code) async {
  final field = find.byType(TextField);
  await reveal(tester, field);
  await tester.enterText(field, code);
  await tester.testTextInput.receiveAction(TextInputAction.search);
  await tester.pumpAndSettle();
}

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));
  MaintenanceServer server() {
    final result = MaintenanceServer();
    addTearDown(result.api.close);
    return result;
  }

  testWidgets('a rejected start keeps repair outcome controls unavailable', (
    tester,
  ) async {
    final backend = server()..rejectStart = true;
    await mount(
      tester,
      TechnicianMaintenanceScanScreen(
        api: backend.api,
        expectedLog: job(1, 'Printer', 'scheduled'),
      ),
    );
    await scan(tester, 'PR-1');
    await reveal(tester, find.text('Start work'));
    await tester.tap(find.text('Start work'));
    await tester.pumpAndSettle();
    expect(find.text('Continue work'), findsNothing);
    await reveal(tester, find.text('Unable to Start'));
    expect(find.text('This job is no longer assigned to you.'), findsOneWidget);
    expect(backend.status, 'scheduled');
  });

  testWidgets(
    'beyond repair requires an unserviceable condition and explanation',
    (tester) async {
      final backend = server();
      await mount(
        tester,
        ResolveMaintenanceScreen(
          log: job(1, 'Printer', 'ongoing'),
          api: backend.api,
        ),
        compact: true,
      );
      await tester.enterText(
        find.widgetWithText(TextFormField, 'Work performed'),
        'Tested damaged power board.',
      );
      final outcome = find.byType(DropdownButtonFormField<String>);
      await reveal(tester, outcome);
      await tester.tap(outcome);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Beyond Repair').last);
      await tester.pumpAndSettle();
      final condition = find.byType(DropdownButtonFormField<int>);
      await reveal(tester, condition);
      await tester.tap(condition);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Good').last);
      await tester.pumpAndSettle();
      await reveal(tester, find.text('Review outcome'));
      await tester.tap(find.text('Review outcome'));
      await tester.pumpAndSettle();
      expect(find.byType(AlertDialog), findsNothing);
      await reveal(tester, find.text('Beyond Repair requires Unserviceable.'));
      expect(backend.requests, isEmpty);
      await reveal(tester, condition);
      await tester.tap(condition);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Unserviceable').last);
      await tester.pumpAndSettle();
      final remarks = find.widgetWithText(TextFormField, 'Remarks');
      await reveal(tester, remarks);
      await tester.enterText(
        remarks,
        'Board is burnt and a replacement is unavailable.',
      );
      await reveal(tester, find.text('Review outcome'));
      await tester.tap(find.text('Review outcome'));
      await tester.pumpAndSettle();
      expect(find.text('Review maintenance outcome'), findsOneWidget);
      expect(backend.requests, isEmpty);
      expect(tester.takeException(), isNull);
      await tester.tap(find.text('Back to editing'));
      await tester.pumpAndSettle();
    },
  );

  testWidgets('home loads honest counts and filters work on narrow screens', (
    tester,
  ) async {
    final backend = server()..loading = Completer<void>();
    await mount(
      tester,
      TechnicianHomeScreen(user: const {'first_name': 'Ana'}, api: backend.api),
      compact: true,
      settle: false,
    );
    expect(find.byType(LinearProgressIndicator), findsOneWidget);
    expect(find.text('Scheduled 0'), findsNothing);
    backend.loading!.complete();
    await tester.pumpAndSettle();
    expect(find.text('Hello, Ana'), findsOneWidget);
    await tester.tap(find.text('Scheduled 1'));
    await tester.pumpAndSettle();
    await reveal(tester, find.text('Printer'));
    expect(find.text('Printer'), findsOneWidget);
    expect(find.text('Laptop'), findsNothing);
    await reveal(tester, find.text('Ongoing'));
    await tester.tap(find.text('Ongoing'));
    await tester.pumpAndSettle();
    await reveal(tester, find.text('Laptop'));
    expect(find.text('Laptop'), findsOneWidget);
    expect(find.text('Printer'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('failed home load has retry and no false empty state', (
    tester,
  ) async {
    final backend = server()..fail = true;
    await mount(tester, TechnicianHomeScreen(user: const {}, api: backend.api));
    expect(find.text('Connection unavailable'), findsOneWidget);
    expect(find.text('No maintenance waiting'), findsNothing);
    backend.fail = false;
    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();
    expect(find.text('Scheduled 1'), findsOneWidget);
  });

  testWidgets(
    'history search opens read-only notes and missing historical condition',
    (tester) async {
      final backend = server();
      await mount(
        tester,
        TechnicianHomeScreen(user: const {}, api: backend.api),
        compact: true,
      );
      await tester.tap(find.text('History'));
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField), 'PR-3');
      await tester.pumpAndSettle();
      expect(find.text('Desktop'), findsOneWidget);
      expect(find.text('Old monitor'), findsNothing);
      await reveal(tester, find.text('View record'));
      await tester.tap(find.text('View record'));
      await tester.pumpAndSettle();
      expect(find.text('Saved record · Read-only'), findsOneWidget);
      await reveal(tester, find.text('Cleaned fan.'));
      expect(find.text('Not recorded (legacy)'), findsNothing);
      expect(find.text('Not recorded'), findsWidgets);
      expect(find.text('Verify asset'), findsNothing);
      expect(find.byType(TextField), findsNothing);
      expect(backend.requests, isEmpty);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'job review and QR verification do not start work automatically',
    (tester) async {
      final backend = server();
      await mount(
        tester,
        TechnicianHomeScreen(user: const {}, api: backend.api),
      );
      await tester.tap(find.text('Scheduled 1'));
      await tester.pumpAndSettle();
      await reveal(tester, find.text('View job'));
      await tester.tap(find.text('View job'));
      await tester.pumpAndSettle();
      expect(backend.requests, isEmpty);
      await reveal(tester, find.text('Verify asset'));
      await tester.tap(find.text('Verify asset'));
      await tester.pumpAndSettle();
      await scan(tester, 'PR-1');
      expect(backend.requests.single['maintenance_log_id'], 1);
      expect(backend.status, 'scheduled');
      await reveal(tester, find.text('Start work'));
      await tester.tap(find.text('Start work'));
      await tester.pumpAndSettle();
      expect(backend.status, 'ongoing');
      expect(backend.requests.last['action'], 'update_maintenance_status');
      await tester.pageBack();
      await tester.pumpAndSettle();
      expect(find.text('Assigned maintenance'), findsOneWidget);
      expect(find.text('Printer'), findsNothing);
    },
  );

  testWidgets(
    'wrong scan clears a previous match and never offers new repair for a selected job',
    (tester) async {
      final backend = server();
      await mount(
        tester,
        TechnicianMaintenanceScanScreen(
          api: backend.api,
          expectedLog: job(1, 'Printer', 'scheduled'),
        ),
        compact: true,
      );
      await scan(tester, 'PR-1');
      await reveal(tester, find.text('Start work'));
      backend.mismatch = true;
      await scan(tester, 'PR-99');
      expect(find.text('Start work'), findsNothing);
      expect(find.text('Continue work'), findsNothing);
      expect(find.text('Start repair'), findsNothing);
      expect(
        backend.requests.every(
          (request) => request['action'] == 'verify_maintenance_asset_scan',
        ),
        isTrue,
      );
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('scan navigation returns to Work without stacking tab screens', (
    tester,
  ) async {
    final backend = server();
    await mount(tester, TechnicianHomeScreen(user: const {}, api: backend.api));
    await tester.tap(find.text('Scan'));
    await tester.pumpAndSettle();
    expect(find.text('Asset details'), findsOneWidget);
    expect(find.text('Maintenance work'), findsOneWidget);
    await tester.tap(find.text('Work'));
    await tester.pumpAndSettle();
    expect(find.byType(TechnicianMaintenanceScanScreen), findsNothing);
    expect(
      tester.widget<NavigationBar>(find.byType(NavigationBar)).selectedIndex,
      2,
    );
  });

  testWidgets(
    'completion validates condition and cost, then reviews before submitting',
    (tester) async {
      final backend = server();
      Map<String, dynamic>? saved;
      await mount(
        tester,
        Builder(
          builder: (context) => Scaffold(
            body: TextButton(
              child: const Text('Open outcome'),
              onPressed: () async {
                saved = await Navigator.of(context).push<Map<String, dynamic>>(
                  MaterialPageRoute(
                    builder: (_) => ResolveMaintenanceScreen(
                      log: job(1, 'Printer', 'ongoing'),
                      api: backend.api,
                    ),
                  ),
                );
              },
            ),
          ),
        ),
      );
      await tester.tap(find.text('Open outcome'));
      await tester.pumpAndSettle();
      final work = find
          .byWidgetPredicate((w) => w is TextFormField && w.controller != null)
          .first;
      await tester.enterText(work, 'Replaced power supply.');
      final condition = find.byType(DropdownButtonFormField<int>);
      await reveal(tester, condition);
      await tester.tap(condition);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Good').last);
      await tester.pumpAndSettle();
      final cost = find.widgetWithText(TextFormField, 'Repair cost');
      await reveal(tester, cost);
      await tester.enterText(cost, '-1');
      await reveal(tester, find.text('Review outcome'));
      await tester.tap(find.text('Review outcome'));
      await tester.pumpAndSettle();
      expect(find.byType(AlertDialog), findsNothing);
      expect(backend.requests, isEmpty);
      await reveal(tester, cost);
      await tester.enterText(cost, '150');
      await reveal(tester, find.text('Review outcome'));
      await tester.tap(find.text('Review outcome'));
      await tester.pumpAndSettle();
      expect(find.text('Review maintenance outcome'), findsOneWidget);
      expect(backend.requests, isEmpty);
      await tester.tap(find.text('Submit outcome'));
      await tester.pumpAndSettle();
      expect(backend.requests.single['resulting_condition_rate_id'], 2);
      expect(backend.requests.single['repair_cost'], 150);
      expect(saved?['resulting_condition_label'], 'Good');
      expect(saved?['maintenance_status'], 'resolved');
      expect(tester.takeException(), isNull);
    },
  );
}
