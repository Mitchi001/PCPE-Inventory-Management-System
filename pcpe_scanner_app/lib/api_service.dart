import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import 'api_http_client.dart' if (dart.library.html) 'api_http_client_web.dart';

class ApiService {
  static const String defaultBaseUrl = 'http://192.168.137.144:8000/api';
  static const String baseUrl = defaultBaseUrl;
  static const String _baseUrlPreferenceKey = 'api_base_url';

  ApiService({http.Client? client, String? baseUrl})
    : _client = client ?? createHttpClient(),
      _baseUrlOverride = baseUrl == null ? null : normalizeBaseUrl(baseUrl);

  final http.Client _client;
  final String? _baseUrlOverride;
  String? _cookie;
  String? _token;

  static ApiService withBaseUrl(String baseUrl, {http.Client? client}) {
    return ApiService(client: client, baseUrl: baseUrl);
  }

  static String normalizeBaseUrl(String value) {
    var normalized = value.trim();
    if (normalized.isEmpty) return defaultBaseUrl;

    if (!normalized.startsWith(RegExp(r'https?://', caseSensitive: false))) {
      normalized = 'http://$normalized';
    }

    normalized = normalized.replaceFirst(RegExp(r'/+$'), '');
    if (!normalized.toLowerCase().endsWith('/api')) {
      normalized = '$normalized/api';
    }

    return normalized;
  }

  static Future<String> currentBaseUrl() async {
    final prefs = await SharedPreferences.getInstance();
    return normalizeBaseUrl(
      prefs.getString(_baseUrlPreferenceKey) ?? defaultBaseUrl,
    );
  }

  static Future<void> saveBaseUrl(String baseUrl) async {
    final prefs = await SharedPreferences.getInstance();
    if (!prefs.containsKey('auth_base_url') && prefs.containsKey('api_token')) {
      await prefs.setString('auth_base_url', await currentBaseUrl());
    }
    await prefs.setString(_baseUrlPreferenceKey, normalizeBaseUrl(baseUrl));
  }

  Future<String> _resolvedBaseUrl() async {
    return _baseUrlOverride ?? currentBaseUrl();
  }

  Future<void> loadAuth() async {
    final prefs = await SharedPreferences.getInstance();
    final authServer = prefs.getString('auth_base_url') ?? await currentBaseUrl();
    if (authServer != await _resolvedBaseUrl()) {
      _token = null;
      _cookie = null;
      return;
    }
    _token = prefs.getString('api_token');

    if (!kIsWeb) {
      _cookie = prefs.getString('session_cookie');
    }
  }

  Future<void> saveAuth(http.Response response) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('auth_base_url', await _resolvedBaseUrl());
    final decoded = jsonDecode(response.body);
    final token = decoded['token']?.toString() ?? '';
    await prefs.setString('queue_owner_id', decoded['user']?['user_id']?.toString() ?? 'unknown');

    if (token.isNotEmpty) {
      _token = token;
      await prefs.setString('api_token', token);
    }

    if (kIsWeb) return;

    final rawCookie = response.headers['set-cookie'];
    if (rawCookie == null) return;

    _cookie = rawCookie.split(';').first;
    await prefs.setString('session_cookie', _cookie!);
  }

  Map<String, String> get headers => {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
    if (_token != null) 'Authorization': 'Bearer $_token',
    if (!kIsWeb && _cookie != null) 'Cookie': _cookie!,
  };

  Future<Map<String, dynamic>> login(String username, String password) async {
    await loadAuth();
    final url = await _resolvedBaseUrl();

    final response = await _client.post(
      Uri.parse('$url/auth'),
      headers: headers,
      body: jsonEncode({'username': username, 'password': password}),
    ).timeout(const Duration(seconds: 30));

    if (response.statusCode >= 400) {
      throw ApiException(jsonDecode(response.body)['error'] ?? 'Login failed');
    }

    await saveAuth(response);

    return jsonDecode(response.body);
  }

  Future<void> logout() async {
    await loadAuth();
    final url = await _resolvedBaseUrl();
    try {
      await _client.post(Uri.parse('$url/auth'), headers: headers, body: jsonEncode({'action': 'logout'})).timeout(const Duration(seconds: 15));
    } catch (_) {
      // Local sign-out must still work when the server is unreachable.
    }
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove('auth_base_url');
    await prefs.remove('api_token');
    await prefs.remove('session_cookie');
    await prefs.remove('queue_owner_id');
    _token = null;
    _cookie = null;
  }

  void close() => _client.close();

  Future<Map<String, dynamic>> health({
    Duration timeout = const Duration(seconds: 5),
  }) async {
    final url = await _resolvedBaseUrl();

    final response = await _client.get(
      Uri.parse('$url/health'),
      headers: const {'Accept': 'application/json'},
    ).timeout(timeout);

    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        _errorMessage(response, 'Unable to connect to server'),
      );
    }

    final decoded = jsonDecode(response.body);
    if (decoded is! Map<String, dynamic> || decoded['ok'] != true) {
      throw const ApiException('The server did not return a valid health response.');
    }
    return decoded;
  }

  Future<Map<String, dynamic>> getScannerInventory() async {
    await loadAuth();
    final url = await _resolvedBaseUrl();

    final response = await _client.get(
      Uri.parse('$url/inventory-sessions?mode=scanner'),
      headers: headers,
    ).timeout(const Duration(seconds: 30));

    if (response.statusCode >= 400) {
      throw ApiException(_errorMessage(response, 'Unable to load session'));
    }

    return jsonDecode(response.body);
  }

  Future<Map<String, dynamic>> previewHelperInvitation(String qrCode) async {
    final url = await _resolvedBaseUrl();
    final response = await _client.post(
      Uri.parse('$url/inventory-sessions'),
      headers: const {'Content-Type': 'application/json', 'Accept': 'application/json'},
      body: jsonEncode({'action': 'helper_preview', 'session_qr_code': qrCode}),
    ).timeout(const Duration(seconds: 30));
    if (response.statusCode >= 400) {
      throw ApiException(_errorMessage(response, 'Unable to read invitation'), statusCode: response.statusCode);
    }
    return jsonDecode(response.body);
  }

  Future<Map<String, dynamic>> joinHelperSession({
    required String sessionQrCode,
    required String helperName,
    required String deviceId,
  }) async {
    final url = await _resolvedBaseUrl();

    final response = await _client.post(
      Uri.parse('$url/inventory-sessions'),
      headers: const {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: jsonEncode({
        'action': 'helper_join',
        'session_qr_code': sessionQrCode,
        'helper_name': helperName,
        'device_id': deviceId,
      }),
    ).timeout(const Duration(seconds: 30));

    if (response.statusCode >= 400) {
      throw ApiException(_errorMessage(response, 'Unable to join session'));
    }

    return jsonDecode(response.body);
  }

  Future<Map<String, dynamic>> previewAsset(
    int sessionId,
    String qrCode, {
    String? helperToken,
  }) async {
    if (helperToken == null || helperToken.isEmpty) {
      await loadAuth();
    }
    final url = await _resolvedBaseUrl();

    final response = await _client.post(
      Uri.parse('$url/inventory-counts'),
      headers: headers,
      body: jsonEncode({
        'action': 'preview',
        'session_id': sessionId,
        'qr_code_string': qrCode,
        if (helperToken != null && helperToken.isNotEmpty)
          'helper_token': helperToken,
      }),
    ).timeout(const Duration(seconds: 30));

    if (response.statusCode >= 400) {
      throw ApiException(
        jsonDecode(response.body)['message'] ?? 'Unable to preview asset',
        statusCode: response.statusCode,
      );
    }

    return jsonDecode(response.body);
  }

  Future<Map<String, dynamic>> saveScan({
    required int sessionId,
    required String qrCode,
    int? conditionRateId,
    String scannedLocation = '',
    String remarks = '',
    String? helperToken,
    bool foundInAssignedScope = false,
  }) async {
    if (helperToken == null || helperToken.isEmpty) {
      await loadAuth();
    }
    final url = await _resolvedBaseUrl();

    final response = await _client.post(
      Uri.parse('$url/inventory-counts'),
      headers: headers,
      body: jsonEncode({
        'action': 'scan',
        'session_id': sessionId,
        'qr_code_string': qrCode,
        'observed_condition_rate_id': conditionRateId,
        'scanned_location': scannedLocation,
        'remarks': remarks,
        'found_in_assigned_scope': foundInAssignedScope,
        if (helperToken != null && helperToken.isNotEmpty)
          'helper_token': helperToken,
      }),
    ).timeout(const Duration(seconds: 30));

    if (response.statusCode >= 400) {
      throw ApiException(
        _errorMessage(response, 'Unable to save scan'),
        statusCode: response.statusCode,
      );
    }

    return jsonDecode(response.body);
  }

  Future<Map<String, dynamic>> getInventoryCounts({
    int? sessionId,
    String? helperToken,
  }) async {
    if (helperToken == null || helperToken.isEmpty) {
      await loadAuth();
    }
    final url = await _resolvedBaseUrl();
    final query = <String, String>{
      if (sessionId != null && sessionId > 0) 'session_id': sessionId.toString(),
      if (helperToken != null && helperToken.isNotEmpty)
        'helper_token': helperToken,
    };

    final response = await _client.get(
      Uri.parse('$url/inventory-counts').replace(
        queryParameters: query.isEmpty ? null : query,
      ),
      headers: headers,
    ).timeout(const Duration(seconds: 30));

    if (response.statusCode >= 400) {
      throw ApiException(_errorMessage(response, 'Unable to load scans'));
    }

    return jsonDecode(response.body);
  }

  Future<Map<String, dynamic>> getInspectionDashboard() async {
    await loadAuth();
    final url = await _resolvedBaseUrl();

    final response = await _client.get(
      Uri.parse('$url/inspections'),
      headers: headers,
    ).timeout(const Duration(seconds: 30));

    if (response.statusCode >= 400) {
      throw ApiException(
        _errorMessage(response, 'Unable to load inspections'),
      );
    }

    return jsonDecode(response.body);
  }

  Future<Map<String, dynamic>> getInspectionAssignments() async {
    await loadAuth();
    final url = await _resolvedBaseUrl();

    final response = await _client.get(
      Uri.parse('$url/inspections').replace(
        queryParameters: {'action': 'assignments'},
      ),
      headers: headers,
    ).timeout(const Duration(seconds: 30));

    if (response.statusCode >= 400) {
      throw ApiException(
        _errorMessage(response, 'Unable to load assigned inspections'),
      );
    }

    return jsonDecode(response.body);
  }

  Future<Map<String, dynamic>> getInspectionDetail(int assignmentId) async {
    await loadAuth();
    final url = await _resolvedBaseUrl();

    final response = await _client.get(
      Uri.parse('$url/inspections').replace(
        queryParameters: {
          'action': 'detail',
          'inspection_assignment_id': assignmentId.toString(),
        },
      ),
      headers: headers,
    ).timeout(const Duration(seconds: 30));

    if (response.statusCode >= 400) {
      throw ApiException(
        _errorMessage(response, 'Unable to load inspection details'),
      );
    }

    return jsonDecode(response.body);
  }

  Future<Map<String, dynamic>> getInspectionHistory() async {
    await loadAuth();
    final url = await _resolvedBaseUrl();
    final response = await _client.get(
      Uri.parse('$url/inspections').replace(queryParameters: {'action': 'history'}),
      headers: headers,
    ).timeout(const Duration(seconds: 30));
    if (response.statusCode >= 400) {
      throw ApiException(_errorMessage(response, 'Unable to load inspection history'));
    }
    return jsonDecode(response.body);
  }

  Future<Map<String, dynamic>> startInspection(int assignmentId) async {
    return _postInspectionAction({
      'action': 'start',
      'inspection_assignment_id': assignmentId,
    }, 'Unable to start inspection');
  }

  Future<Map<String, dynamic>> scanInspectionAsset({
    required int assignmentId,
    required String qrCode,
  }) async {
    return _postInspectionAction({
      'action': 'scan',
      'inspection_assignment_id': assignmentId,
      'qr_code_string': qrCode,
    }, 'Unable to verify inspection asset');
  }

  Future<Map<String, dynamic>> submitInspection({
    required int assignmentId,
    required String inspectionDate,
    required String observedLocation,
    required int observedConditionRateId,
    required bool identityVerified,
    required bool locationVerified,
    required bool conditionVerified,
    required String findings,
    String unserviceableReason = '',
    String remarks = '',
  }) async {
    return _postInspectionAction({
      'action': 'submit',
      'inspection_assignment_id': assignmentId,
      'inspection_date': inspectionDate,
      'observed_location': observedLocation,
      'observed_condition_rate_id': observedConditionRateId,
      'identity_verified': identityVerified,
      'location_verified': locationVerified,
      'condition_verified': conditionVerified,
      'findings': findings,
      'unserviceable_reason': observedConditionRateId >= 5 ? unserviceableReason.trim() : null,
      'remarks': remarks,
    }, 'Unable to submit inspection');
  }

  Future<Map<String, dynamic>> getMaintenanceLogs({int limit = 100}) async {
    await loadAuth();
    final url = await _resolvedBaseUrl();

    final response = await _client.get(
      Uri.parse('$url/alerts').replace(
        queryParameters: {
          'action': 'maintenance_logs',
          'limit': limit.toString(),
        },
      ),
      headers: headers,
    ).timeout(const Duration(seconds: 30));

    if (response.statusCode >= 400) {
      throw ApiException(
        _errorMessage(response, 'Unable to load maintenance logs'),
      );
    }

    return jsonDecode(response.body);
  }

  Future<Map<String, dynamic>> previewMaintenanceAssetScan({
    required String qrCode,
  }) async {
    return _postAlertAction({
      'action': 'preview_maintenance_asset_scan',
      'qr_code_string': qrCode,
    }, 'Unable to verify asset scan');
  }

  Future<Map<String, dynamic>> verifyMaintenanceAssetScan({
    required String qrCode,
    int? maintenanceLogId,
  }) async {
    final body = <String, dynamic>{
      'action': 'verify_maintenance_asset_scan',
      'qr_code_string': qrCode,
    };
    if (maintenanceLogId != null) {
      body['maintenance_log_id'] = maintenanceLogId;
    }

    return _postAlertAction(body, 'Unable to verify maintenance asset');
  }

  Future<Map<String, dynamic>> updateMaintenanceStatus({
    required int maintenanceLogId,
    required String status,
  }) async {
    return _postAlertAction({
      'action': 'update_maintenance_status',
      'maintenance_log_id': maintenanceLogId,
      'maintenance_status': status,
    }, 'Unable to update maintenance status');
  }

  Future<Map<String, dynamic>> createTechnicianMaintenance({
    required int assetId,
    required String maintenanceType,
  }) async {
    return _postAlertAction({
      'action': 'add_maintenance_log',
      'asset_id': assetId,
      'maintenance_type': maintenanceType,
      'maintenance_status': 'ongoing',
    }, 'Unable to start maintenance');
  }

  Future<Map<String, dynamic>> resolveMaintenanceLog({
    required int maintenanceLogId,
    required String workDone,
    required int resultingConditionRateId,
    required String dateResolved,
    required double repairCost,
    String maintenanceStatus = 'resolved',
    String followUpMaintenanceDate = '',
    String remarks = '',
  }) async {
    return _postAlertAction({
      'action': 'resolve_maintenance_log',
      'maintenance_log_id': maintenanceLogId,
      'maintenance_status': maintenanceStatus,
      'work_done': workDone,
      'resulting_condition_rate_id': resultingConditionRateId,
      'date_resolved': dateResolved,
      'repair_cost': repairCost,
      'follow_up_maintenance_date': followUpMaintenanceDate,
      'remarks': remarks,
    }, 'Unable to resolve maintenance log');
  }

  Future<Map<String, dynamic>> _postAlertAction(
    Map<String, dynamic> body,
    String fallback,
  ) async {
    await loadAuth();
    final url = await _resolvedBaseUrl();

    final response = await _client.post(
      Uri.parse('$url/alerts'),
      headers: headers,
      body: jsonEncode(body),
    ).timeout(const Duration(seconds: 30));

    if (response.statusCode >= 400) {
      throw ApiException(_errorMessage(response, fallback));
    }

    return jsonDecode(response.body);
  }

  Future<Map<String, dynamic>> _postInspectionAction(
    Map<String, dynamic> body,
    String fallback,
  ) async {
    await loadAuth();
    final url = await _resolvedBaseUrl();

    final response = await _client.post(
      Uri.parse('$url/inspections'),
      headers: headers,
      body: jsonEncode(body),
    ).timeout(const Duration(seconds: 30));

    if (response.statusCode >= 400) {
      throw ApiException(_errorMessage(response, fallback));
    }

    return jsonDecode(response.body);
  }

  String _errorMessage(http.Response response, String fallback) {
    try {
      final decoded = jsonDecode(response.body);
      return (decoded['message'] ?? decoded['error'] ?? fallback).toString();
    } catch (_) {
      return fallback;
    }
  }
}

class ApiException implements Exception {
  const ApiException(this.message, {this.statusCode});

  final int? statusCode;
  bool get isPermanentScanFailure => [400, 403, 404, 409, 422].contains(statusCode);

  final String message;

  @override
  String toString() => message;
}
