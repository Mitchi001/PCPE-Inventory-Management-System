import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:pcpe_scanner_app/api_service.dart';
import 'package:pcpe_scanner_app/main.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  test('logout revokes the server token before clearing local credentials', () async {
    SharedPreferences.setMockInitialValues({'api_token': 'test-token', 'queue_owner_id': '1'});
    var called = false;
    final api = ApiService(client: MockClient((request) async {
      called = true;
      expect(request.headers['Authorization'], 'Bearer test-token');
      expect(jsonDecode(request.body)['action'], 'logout');
      return http.Response('{}', 200);
    }));
    await api.logout();
    expect(called, isTrue);
    expect((await SharedPreferences.getInstance()).getString('api_token'), isNull);
  });
  test('offline queues are isolated between user accounts and servers', () async {
    SharedPreferences.setMockInitialValues({'queue_owner_id': '1'});
    await OfflineScanQueue.enqueue({'qr_code': 'A'});
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('queue_owner_id', '2');
    expect(await OfflineScanQueue.load(), isEmpty);
    await prefs.setString('queue_owner_id', '1');
    expect((await OfflineScanQueue.load()).single['qr_code'], 'A');
    await ApiService.saveBaseUrl('http://different-server/api');
    expect(await OfflineScanQueue.load(), isEmpty);
  });
  test('scan validation errors preserve HTTP status and readable message', () async {
    SharedPreferences.setMockInitialValues({});
    final api = ApiService(client: MockClient((_) async => http.Response('{"message":"Session closed"}', 409)));
    await expectLater(api.saveScan(sessionId: 1, qrCode: 'A'), throwsA(isA<ApiException>().having((e) => e.isPermanentScanFailure, 'permanent', true).having((e) => e.message, 'message', 'Session closed')));
  });
}
