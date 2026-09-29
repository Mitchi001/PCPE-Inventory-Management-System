import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:pcpe_scanner_app/api_service.dart';
import 'package:pcpe_scanner_app/main.dart';
import 'package:pcpe_scanner_app/server_connection_status.dart';

void main() {
  testWidgets('checks on opening and retries after a failed connection', (
    tester,
  ) async {
    var attempts = 0;
    final response = Completer<void>();
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: ServerConnectionStatus(
            baseUrl: 'http://server/api',
            checkConnection: (url) async {
              expect(url, 'http://server/api');
              attempts++;
              if (attempts == 1) throw Exception('Offline');
              await response.future;
            },
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Cannot reach server'), findsOneWidget);
    await tester.tap(find.text('Retry'));
    await tester.pump();
    expect(find.text('Checking server…'), findsOneWidget);
    expect(find.text('Retry'), findsNothing);
    response.complete();
    await tester.pumpAndSettle();
    expect(find.text('Server available'), findsOneWidget);
    expect(attempts, 2);
  });

  testWidgets('ignores an old result after changing the server', (
    tester,
  ) async {
    final oldResponse = Completer<void>();
    Future<void> check(String url) async {
      if (url == 'http://old/api') await oldResponse.future;
    }

    Widget screen(String url) => MaterialApp(
      home: Scaffold(
        body: ServerConnectionStatus(baseUrl: url, checkConnection: check),
      ),
    );
    await tester.pumpWidget(screen('http://old/api'));
    await tester.pumpWidget(screen('http://new/api'));
    await tester.pumpAndSettle();
    expect(find.text('Server available'), findsOneWidget);
    oldResponse.completeError(Exception('Old server offline'));
    await tester.pumpAndSettle();
    expect(find.text('Server available'), findsOneWidget);
    expect(find.text('Cannot reach server'), findsNothing);
  });

  testWidgets('rechecks when returning from network settings', (tester) async {
    var attempts = 0;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: ServerConnectionStatus(
            baseUrl: 'http://server/api',
            checkConnection: (_) async {
              attempts++;
            },
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    tester.binding.handleAppLifecycleStateChanged(
      AppLifecycleState.paused,
    );
    tester.binding.handleAppLifecycleStateChanged(
      AppLifecycleState.resumed,
    );
    await tester.pumpAndSettle();
    expect(attempts, 2);
  });

  testWidgets('finishing a check after disposal is safe', (tester) async {
    final response = Completer<void>();
    await tester.pumpWidget(
      MaterialApp(
        home: ServerConnectionStatus(
          baseUrl: 'http://server/api',
          checkConnection: (_) => response.future,
        ),
      ),
    );
    await tester.pumpWidget(const SizedBox());
    response.complete();
    await tester.pump();
    expect(tester.takeException(), isNull);
  });

  testWidgets('uses the saved URL and rechecks after saving server settings', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({
      'api_base_url': 'http://saved/api',
    });
    await tester.pumpWidget(const PcpeScannerApp());
    await tester.pumpAndSettle();
    final original = tester.widget<ServerConnectionStatus>(
      find.byType(ServerConnectionStatus),
    );
    expect(original.baseUrl, 'http://saved/api');
    await tester.ensureVisible(find.text('Server settings'));
    await tester.tap(find.text('Server settings'));
    await tester.pumpAndSettle();
    await tester.enterText(
      find.descendant(
        of: find.byType(ServerSettingsDialog),
        matching: find.byType(TextField),
      ),
      'http://new-server:8000',
    );
    await tester.tap(find.text('Save'));
    await tester.pumpAndSettle();
    final updated = tester.widget<ServerConnectionStatus>(
      find.byType(ServerConnectionStatus),
    );
    expect(updated.baseUrl, 'http://new-server:8000/api');
    expect(updated.key, isNot(original.key));
    expect(await ApiService.currentBaseUrl(), updated.baseUrl);
  });

  test(
    'health check accepts the backend response without sending a token',
    () async {
      final api = ApiService.withBaseUrl(
        'http://server/api',
        client: MockClient((request) async {
          expect(request.url.toString(), 'http://server/api/health');
          expect(request.headers['Authorization'], isNull);
          return http.Response(jsonEncode({'ok': true, 'app': 'PCPE'}), 200);
        }),
      );
      addTearDown(api.close);
      expect((await api.health())['ok'], isTrue);
    },
  );

  for (final body in [
    '{}',
    '{"ok":false}',
    '[]',
    '<html>Wrong server</html>',
  ]) {
    test('health check rejects an invalid response: $body', () async {
      final api = ApiService.withBaseUrl(
        'http://server/api',
        client: MockClient((_) async => http.Response(body, 200)),
      );
      addTearDown(api.close);
      await expectLater(api.health(), throwsA(anything));
    });
  }

  test('health check rejects HTTP errors even with an ok response', () async {
    final api = ApiService.withBaseUrl(
      'http://server/api',
      client: MockClient((_) async => http.Response('{"ok":true}', 503)),
    );
    addTearDown(api.close);
    await expectLater(api.health(), throwsA(isA<ApiException>()));
  });

  test('health check times out when the server does not respond', () async {
    final response = Completer<http.Response>();
    final api = ApiService.withBaseUrl(
      'http://server/api',
      client: MockClient((_) => response.future),
    );
    addTearDown(api.close);
    await expectLater(
      api.health(timeout: const Duration(milliseconds: 10)),
      throwsA(isA<TimeoutException>()),
    );
    response.complete(http.Response('{"ok":true}', 200));
  });
}
