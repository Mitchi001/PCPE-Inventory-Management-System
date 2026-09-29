import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:pcpe_scanner_app/api_service.dart';
import 'package:pcpe_scanner_app/main.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  Future<void> mount(
    WidgetTester tester,
    ApiService api, {
    bool compact = false,
  }) async {
    tester.view.physicalSize = compact
        ? const Size(320, 700)
        : const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(api.close);
    await tester.pumpWidget(
      MaterialApp(
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(
            context,
          ).copyWith(textScaler: TextScaler.linear(compact ? 1.5 : 1)),
          child: child!,
        ),
        home: AssetScannerScreen(
          api: api,
          session: const {
            'inventory_count_session_id': 1,
            'session_name': 'Inventory 2026',
            'status_id': 13,
            'helper_office_name': 'Guidance, Harpooner, Registrar Office',
          },
          helperName: 'Kotloi',
          helperToken: 'helper-test-token',
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  Future<void> tapVisible(WidgetTester tester, String label) async {
    if (find.text(label).evaluate().isEmpty) {
      await tester.scrollUntilVisible(
        find.text(label),
        200,
        scrollable: find.byType(Scrollable).first,
      );
    }
    await tester.ensureVisible(find.text(label));
    await tester.tap(find.text(label));
    await tester.pumpAndSettle();
  }

  testWidgets('missing property number shows asset not found and permits retry', (
    tester,
  ) async {
    await mount(
      tester,
      ApiService(
        client: MockClient((request) async {
          return http.Response(
            jsonEncode({
              'message':
                  'Asset not found. Check the property number, including letters and zeros, or scan the asset QR code.',
            }),
            404,
          );
        }),
      ),
    );
    await tester.enterText(find.byType(TextField).first, 'SMP-ASSET-002-4');
    await tapVisible(tester, 'Find asset');
    expect(find.text('Asset Not Found'), findsOneWidget);
    expect(find.text('Preview Failed'), findsNothing);
    expect(find.textContaining('including letters and zeros'), findsOneWidget);
    expect(find.text('Confirm Scan'), findsNothing);
    await tester.enterText(find.byType(TextField).first, 'SMP-ASSET-O02-4');
    await tester.pumpAndSettle();
    expect(find.text('Asset Not Found'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets(
    'helper starts ready and validates empty lookup inline on narrow screens',
    (tester) async {
      var requests = 0;
      await mount(
        tester,
        ApiService(
          client: MockClient((request) async {
            requests++;
            return http.Response('{"records":[]}', 200);
          }),
        ),
        compact: true,
      );
      expect(find.text('Ready to scan'), findsOneWidget);
      expect(find.text('Assigned locations'), findsOneWidget);
      expect(find.text('Nothing to Scan'), findsNothing);
      await tapVisible(tester, 'Find asset');
      expect(
        find.text('Enter a property number or scan a QR code.'),
        findsOneWidget,
      );
      expect(requests, 0);
      await tester.enterText(find.byType(TextField).first, '2026-001');
      await tester.pumpAndSettle();
      expect(
        find.text('Enter a property number or scan a QR code.'),
        findsNothing,
      );
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('helper can open personal history before scanning', (
    tester,
  ) async {
    http.Request? historyRequest;
    await mount(
      tester,
      ApiService(
        client: MockClient((request) async {
          historyRequest = request;
          return http.Response('{"records":[]}', 200);
        }),
      ),
    );
    expect(tester.getBottomRight(find.text('Scan QR code')).dy, lessThan(550));
    await tapVisible(tester, 'Recent scans');
    expect(find.byType(RecentScansScreen), findsOneWidget);
    expect(
      historyRequest?.url.queryParameters['helper_token'],
      'helper-test-token',
    );
    expect(historyRequest?.url.queryParameters['session_id'], '1');
    await tester.pageBack();
    await tester.pumpAndSettle();
    expect(find.text('Ready to scan'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets(
    'lookup distinguishes duplicates and saves with helper identity',
    (tester) async {
      final actions = <String>[];
      await mount(
        tester,
        ApiService(
          client: MockClient((request) async {
            final body = jsonDecode(request.body) as Map<String, dynamic>;
            expect(body['helper_token'], 'helper-test-token');
            actions.add(body['action'] as String);
            return http.Response(
              jsonEncode({
                'asset_found': true,
                'asset_name': 'Office chair',
                'property_number': body['qr_code_string'],
                'is_duplicate': body['qr_code_string'] == 'DUPLICATE' ? 1 : 0,
                'message': 'Scan saved.',
                'scan_status_label': 'Matched',
              }),
              200,
            );
          }),
        ),
      );
      await tester.enterText(find.byType(TextField).first, 'DUPLICATE');
      await tapVisible(tester, 'Find asset');
      expect(find.text('Already Scanned'), findsOneWidget);
      await tester.enterText(find.byType(TextField).first, '2026-001');
      await tester.pumpAndSettle();
      expect(find.text('Confirm Scan'), findsNothing);
      expect(find.text('Already Scanned'), findsNothing);
      await tapVisible(tester, 'Find asset');
      expect(find.text('Asset Found'), findsOneWidget);
      await tester.scrollUntilVisible(
        find.text('Confirm Scan'),
        250,
        scrollable: find
            .byWidgetPredicate(
              (widget) =>
                  widget is Scrollable &&
                  widget.axisDirection == AxisDirection.down,
            )
            .first,
      );
      await tapVisible(tester, 'Confirm Scan');
      await tester.scrollUntilVisible(
        find.text('Scan next'),
        -250,
        scrollable: find
            .byWidgetPredicate(
              (widget) =>
                  widget is Scrollable &&
                  widget.axisDirection == AxisDirection.down,
            )
            .first,
      );
      expect(find.text('Office chair'), findsOneWidget);
      expect(find.text('2026-001'), findsOneWidget);
      expect(find.text('Scan next'), findsOneWidget);
      expect(actions, ['preview', 'preview', 'scan']);
      expect(tester.takeException(), isNull);
    },
  );
}
