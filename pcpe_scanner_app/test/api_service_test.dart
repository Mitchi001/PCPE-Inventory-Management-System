import 'dart:convert';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:pcpe_scanner_app/api_service.dart';
import 'package:pcpe_scanner_app/main.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  test('inspection sends a distinct trimmed unserviceable reason', () async {
    SharedPreferences.setMockInitialValues({'api_token': 'test-token'});
    final api = ApiService(client: MockClient((request) async {
      final body = jsonDecode(request.body);
      expect(body['unserviceable_reason'], 'Broken paper feed');
      expect(body['findings'], 'Test print failed');
      return http.Response('{}', 200);
    }));
    await api.submitInspection(assignmentId: 1, inspectionDate: '2026-09-26', observedLocation: 'Office', observedConditionRateId: 5, identityVerified: true, locationVerified: true, conditionVerified: true, findings: 'Test print failed', unserviceableReason: '  Broken paper feed  ');
  });
  test('maintenance completion sends the selected resulting condition', () async {
    SharedPreferences.setMockInitialValues({'api_token': 'test-token'});
    final api = ApiService(client: MockClient((request) async {
      final body = jsonDecode(request.body);
      expect(body['resulting_condition_rate_id'], 5);
      expect(body['maintenance_status'], 'beyond_repair');
      expect(body['work_done'], 'Assessed damaged board');
      return http.Response('{}', 200);
    }));
    await api.resolveMaintenanceLog(maintenanceLogId: 1, workDone: 'Assessed damaged board', resultingConditionRateId: 5, dateResolved: '2026-09-15', repairCost: 0, maintenanceStatus: 'beyond_repair');
  });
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
  test('invitation preview uses the scoped QR without account credentials', () async {
    SharedPreferences.setMockInitialValues({'api_token': 'private-clerk-token'});
    final api = ApiService(client: MockClient((request) async {
      expect(request.headers['Authorization'], isNull);
      expect(jsonDecode(request.body)['action'], 'helper_preview');
      expect(jsonDecode(request.body)['session_qr_code'], 'PCPE_HELPER:token');
      return http.Response('{"helper_name":"Helper","office_name":"Library"}', 200);
    }));
    expect((await api.previewHelperInvitation('PCPE_HELPER:token'))['office_name'], 'Library');
  });
  test('helper scan transmits explicit misplaced-asset confirmation', () async {
    SharedPreferences.setMockInitialValues({});
    final api = ApiService(client: MockClient((request) async {
      final body = jsonDecode(request.body);
      expect(body['helper_token'], 'helper-access');
      expect(body['found_in_assigned_scope'], true);
      return http.Response('{}', 200);
    }));
    await api.saveScan(sessionId: 1, qrCode: 'A', helperToken: 'helper-access', foundInAssignedScope: true);
  });
  test('revoked helper access is a permanent queue failure', () async {
    SharedPreferences.setMockInitialValues({});
    final api = ApiService(client: MockClient((_) async => http.Response('{"message":"Helper access revoked"}', 403)));
    await expectLater(api.saveScan(sessionId: 1, qrCode: 'A', helperToken: 'revoked'), throwsA(isA<ApiException>().having((error) => error.isPermanentScanFailure, 'permanent', true)));
  });
  test('scope join sends the helper entered name and device without clerk credentials', () async {
    SharedPreferences.setMockInitialValues({'api_token': 'clerk-secret'});
    final api = ApiService(client: MockClient((request) async {
      expect(request.headers['Authorization'], isNull);
      final body = jsonDecode(request.body);
      expect(body['action'], 'helper_join');
      expect(body['helper_name'], 'Ana');
      expect(body['device_id'], 'phone-A');
      expect(body['session_qr_code'], 'PCPE_HELPER:scope');
      return http.Response('{"helper":{"helper_name":"Ana"},"helper_token":"member-token"}', 200);
    }));
    final result = await api.joinHelperSession(sessionQrCode: 'PCPE_HELPER:scope', helperName: 'Ana', deviceId: 'phone-A');
    expect(result['helper']['helper_name'], 'Ana');
  });
}
