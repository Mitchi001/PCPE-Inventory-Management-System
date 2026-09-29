import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:pcpe_scanner_app/api_service.dart';
import 'package:pcpe_scanner_app/main.dart';

Map<String, dynamic> session(int id, int status, String name) => {
  'inventory_count_session_id': id,
  'session_name': name,
  'status_id': status,
  'scope_label': 'All: All Assets',
  'scope_type': 'all',
  'unique_scanned_assets': 10,
  'target_assets': 74,
};

ApiService apiWith(Map<String, dynamic> response) {
  final api = ApiService(
    client: MockClient((_) async => http.Response(jsonEncode(response), 200)),
  );
  addTearDown(api.close);
  return api;
}

Future<void> mount(
  WidgetTester tester,
  Widget screen, {
  bool compact = false,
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
  await tester.pumpAndSettle();
}

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  for (final state in ['none', 'ambiguous']) {
    testWidgets('$state assignment blocks scanning without offering a picker', (
      tester,
    ) async {
      await mount(
        tester,
        ScannerHomeScreen(
          user: const {'first_name': 'Carla'},
          api: apiWith({
            'assignment_state': state,
            'inventory': null,
            'message': 'Check the web dashboard.',
          }),
        ),
        compact: true,
      );
      expect(
        find.text(
          state == 'none'
              ? 'No active inventory assigned'
              : 'Inventory assignment needs attention',
        ),
        findsOneWidget,
      );
      expect(find.text('Change session'), findsNothing);
      expect(find.text('Session'), findsNothing);
      await tester.tap(find.text('Scan'));
      await tester.pumpAndSettle();
      expect(find.byType(AssetScannerScreen), findsNothing);
      expect(
        tester.widget<NavigationBar>(find.byType(NavigationBar)).selectedIndex,
        0,
      );
      expect(tester.takeException(), isNull);
    });
  }

  testWidgets(
    'old backend joined session is never treated as a scanner assignment',
    (tester) async {
      await mount(
        tester,
        ScannerHomeScreen(
          user: const {'first_name': 'Carla'},
          api: apiWith({
            'joined_session': session(9, 13, 'Old office session'),
          }),
        ),
      );
      expect(find.text('Old office session'), findsNothing);
      expect(find.text('Start scanning'), findsNothing);
      expect(find.textContaining('backend is up to date'), findsOneWidget);
    },
  );

  testWidgets(
    'assignment is rechecked before scanning when the dashboard pauses the count',
    (tester) async {
      var requests = 0;
      final api = ApiService(
        client: MockClient((request) async {
          expect(request.method, 'GET');
          expect(request.url.queryParameters['mode'], 'scanner');
          requests++;
          return http.Response(
            jsonEncode({
              'assignment_state': 'assigned',
              'inventory': session(
                1,
                requests == 1 ? 13 : 16,
                'Annual inventory',
              ),
            }),
            200,
          );
        }),
      );
      addTearDown(api.close);
      await mount(
        tester,
        ScannerHomeScreen(user: const {'first_name': 'Carla'}, api: api),
      );
      await tester.tap(find.text('Start scanning'));
      await tester.pumpAndSettle();
      expect(requests, 2);
      expect(find.byType(AssetScannerScreen), findsNothing);
      expect(find.text('Paused'), findsOneWidget);
    },
  );

  testWidgets(
    'resuming Home reloads the assigned inventory after a dashboard change',
    (tester) async {
      var status = 16;
      final api = ApiService(
        client: MockClient(
          (_) async => http.Response(
            jsonEncode({
              'assignment_state': 'assigned',
              'inventory': session(1, status, 'Annual inventory'),
            }),
            200,
          ),
        ),
      );
      addTearDown(api.close);
      await mount(
        tester,
        ScannerHomeScreen(user: const {'first_name': 'Carla'}, api: api),
      );
      expect(find.text('Paused'), findsOneWidget);
      status = 13;
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await tester.pumpAndSettle();
      expect(find.text('Start scanning'), findsOneWidget);
    },
  );

  testWidgets(
    'History uses the newly assigned main inventory when opening Scan',
    (tester) async {
      await mount(
        tester,
        RecentScansScreen(
          session: session(1, 13, 'Old inventory'),
          selectedNavIndex: 2,
          api: apiWith({
            'records': [],
            'assignment_state': 'assigned',
            'inventory': session(2, 13, 'New main inventory'),
          }),
        ),
      );
      await tester.tap(find.text('Scan'));
      await tester.pumpAndSettle();
      expect(
        tester
            .widget<AssetScannerScreen>(find.byType(AssetScannerScreen))
            .session['inventory_count_session_id'],
        2,
      );
      expect(
        tester.widget<NavigationBar>(find.byType(NavigationBar)).selectedIndex,
        1,
      );
      expect(find.text('Session'), findsNothing);
    },
  );

  testWidgets('home shows progress and opens the selected ongoing session', (
    tester,
  ) async {
    await mount(
      tester,
      ScannerHomeScreen(
        user: const {'first_name': 'Carla'},
        api: apiWith({
          'assignment_state': 'assigned',
          'inventory': session(1, 13, 'Annual inventory'),
        }),
      ),
    );
    expect(find.text('Hello, Carla'), findsOneWidget);
    expect(find.text('Session'), findsNothing);
    expect(find.text('Change session'), findsNothing);
    expect(find.text('Choose session'), findsNothing);
    expect(
      tester
          .widget<NavigationBar>(find.byType(NavigationBar))
          .destinations
          .length,
      3,
    );
    expect(find.text('10 of 74 assets counted'), findsOneWidget);
    expect(find.text('64 remaining'), findsOneWidget);
    await tester.tap(find.text('Start scanning'));
    await tester.pumpAndSettle();
    expect(find.byType(AssetScannerScreen), findsOneWidget);
    expect(find.text('Open camera'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('Find asset'),
      200,
      scrollable: find.byWidgetPredicate(
        (widget) =>
            widget is Scrollable && widget.axisDirection == AxisDirection.down,
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Find asset'), findsOneWidget);
    expect(find.byType(BackButton), findsNothing);
    await tester.tap(find.text('History'));
    await tester.pumpAndSettle();
    expect(find.byType(RecentScansScreen), findsOneWidget);
    expect(
      tester.widget<NavigationBar>(find.byType(NavigationBar)).selectedIndex,
      2,
    );
    expect(find.text('Session'), findsNothing);
    await tester.tap(find.text('Home'));
    await tester.pumpAndSettle();
    expect(find.byType(ScannerHomeScreen), findsOneWidget);
    expect(
      tester.widget<NavigationBar>(find.byType(NavigationBar)).selectedIndex,
      0,
    );
  });

  testWidgets(
    'planned session explains scanning availability and blocks Scan tab',
    (tester) async {
      await mount(
        tester,
        ScannerHomeScreen(
          user: const {'first_name': 'Carla'},
          api: apiWith({
            'assignment_state': 'assigned',
            'inventory': session(1, 12, 'Next inventory'),
          }),
        ),
      );
      expect(
        find.text('Scanning opens when this session starts.'),
        findsOneWidget,
      );
      expect(find.text('Start scanning'), findsNothing);
      await tester.tap(find.text('Scan'));
      await tester.pumpAndSettle();
      expect(find.byType(AssetScannerScreen), findsNothing);
      expect(
        tester.widget<NavigationBar>(find.byType(NavigationBar)).selectedIndex,
        0,
      );
    },
  );

  testWidgets(
    'empty history offers scanning and keeps navigation at the top level',
    (tester) async {
      await mount(
        tester,
        RecentScansScreen(
          session: session(1, 13, 'Annual inventory'),
          selectedNavIndex: 2,
          api: apiWith({
            'records': [],
            'assignment_state': 'assigned',
            'inventory': session(1, 13, 'Annual inventory'),
          }),
        ),
        compact: true,
      );
      expect(find.text('No scans yet'), findsOneWidget);
      expect(find.byType(BackButton), findsNothing);
      await tester.scrollUntilVisible(find.text('Scan an asset'), 200);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Scan an asset'));
      await tester.pumpAndSettle();
      expect(find.byType(AssetScannerScreen), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('completed history has no scanning action', (tester) async {
    await mount(
      tester,
      RecentScansScreen(
        session: session(1, 14, 'Finished inventory'),
        api: apiWith({'records': []}),
      ),
    );
    expect(find.text('Scan an asset'), findsNothing);
    expect(
      find.text('This session is completed. Scan history is still available.'),
      findsOneWidget,
    );
  });

  testWidgets(
    'offline history keeps pending and failed uploads visible separately',
    (tester) async {
      await OfflineScanQueue.enqueue({
        'session_id': 1,
        'qr_code': 'ASSET-1',
        'sync_status': 'pending',
      });
      await OfflineScanQueue.enqueue({
        'session_id': 1,
        'qr_code': 'ASSET-2',
        'sync_status': 'failed_validation',
        'sync_error': 'Session is closed.',
      });
      await OfflineScanQueue.enqueue({
        'session_id': 2,
        'qr_code': 'OTHER-SESSION',
      });
      final api = ApiService(
        client: MockClient((_) async => throw http.ClientException('Offline')),
      );
      addTearDown(api.close);
      await mount(
        tester,
        RecentScansScreen(
          session: session(1, 13, 'Annual inventory'),
          api: api,
        ),
      );
      expect(find.text('1 pending upload'), findsOneWidget);
      expect(find.text('1 need attention'), findsOneWidget);
      expect(find.text('No scans yet'), findsNothing);
      expect(find.text('OTHER-SESSION'), findsNothing);
      expect(find.text('ASSET-1'), findsWidgets);
      await tester.scrollUntilVisible(find.text('Session is closed.'), 250);
      expect(find.text('Needs attention'), findsOneWidget);
      expect(find.text('Session is closed.'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('manual entry remains available on a narrow scanner screen', (
    tester,
  ) async {
    await mount(
      tester,
      AssetScannerScreen(
        session: session(1, 13, 'Annual inventory'),
        selectedNavIndex: 1,
      ),
      compact: true,
    );
    await tester.scrollUntilVisible(
      find.text('Find asset'),
      200,
      scrollable: find.byWidgetPredicate(
        (widget) =>
            widget is Scrollable && widget.axisDirection == AxisDirection.down,
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Find asset'));
    await tester.pumpAndSettle();
    expect(find.text('Nothing to Scan'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
