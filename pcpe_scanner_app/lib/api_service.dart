import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import 'api_http_client.dart'
    if (dart.library.html) 'api_http_client_web.dart';

class ApiService {
  static const String baseUrl = 'http://192.168.137.144:8000/api';

  ApiService({http.Client? client}) : _client = client ?? createHttpClient();

  final http.Client _client;
  String? _cookie;
  String? _token;

  Future<void> loadAuth() async {
    final prefs = await SharedPreferences.getInstance();
    _token = prefs.getString('api_token');

    if (!kIsWeb) {
      _cookie = prefs.getString('session_cookie');
    }
  }

  Future<void> saveAuth(http.Response response) async {
    final prefs = await SharedPreferences.getInstance();
    final decoded = jsonDecode(response.body);
    final token = decoded['token']?.toString() ?? '';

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

    final response = await _client.post(
      Uri.parse('$baseUrl/auth'),
      headers: headers,
      body: jsonEncode({'username': username, 'password': password}),
    );

    if (response.statusCode >= 400) {
      throw ApiException(jsonDecode(response.body)['error'] ?? 'Login failed');
    }

    await saveAuth(response);

    return jsonDecode(response.body);
  }

  Future<Map<String, dynamic>> getCurrentSession() async {
    await loadAuth();

    final response = await _client.get(
      Uri.parse('$baseUrl/inventory-sessions?mode=current'),
      headers: headers,
    );

    if (response.statusCode >= 400) {
      throw ApiException(_errorMessage(response, 'Unable to load session'));
    }

    return jsonDecode(response.body);
  }

  Future<Map<String, dynamic>> getInventorySessions() async {
    await loadAuth();

    final response = await _client.get(
      Uri.parse('$baseUrl/inventory-sessions'),
      headers: headers,
    );

    if (response.statusCode >= 400) {
      throw ApiException(_errorMessage(response, 'Unable to load sessions'));
    }

    return jsonDecode(response.body);
  }

  Future<Map<String, dynamic>> joinSession(int sessionId) async {
    await loadAuth();

    final response = await _client.post(
      Uri.parse('$baseUrl/inventory-sessions'),
      headers: headers,
      body: jsonEncode({'action': 'join', 'session_id': sessionId}),
    );

    if (response.statusCode >= 400) {
      throw ApiException(
        jsonDecode(response.body)['message'] ?? 'Unable to join session',
      );
    }

    return jsonDecode(response.body);
  }

  Future<Map<String, dynamic>> previewAsset(
    int sessionId,
    String qrCode,
  ) async {
    await loadAuth();

    final response = await _client.post(
      Uri.parse('$baseUrl/inventory-counts'),
      headers: headers,
      body: jsonEncode({
        'action': 'preview',
        'session_id': sessionId,
        'qr_code_string': qrCode,
      }),
    );

    if (response.statusCode >= 400) {
      throw ApiException(
        jsonDecode(response.body)['message'] ?? 'Unable to preview asset',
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
  }) async {
    await loadAuth();

    final response = await _client.post(
      Uri.parse('$baseUrl/inventory-counts'),
      headers: headers,
      body: jsonEncode({
        'action': 'scan',
        'session_id': sessionId,
        'qr_code_string': qrCode,
        'observed_condition_rate_id': conditionRateId,
        'scanned_location': scannedLocation,
        'remarks': remarks,
      }),
    );

    if (response.statusCode >= 400) {
      throw ApiException(
        jsonDecode(response.body)['message'] ?? 'Unable to save scan',
      );
    }

    return jsonDecode(response.body);
  }

  Future<Map<String, dynamic>> getInventoryCounts() async {
    await loadAuth();

    final response = await _client.get(
      Uri.parse('$baseUrl/inventory-counts'),
      headers: headers,
    );

    if (response.statusCode >= 400) {
      throw ApiException(_errorMessage(response, 'Unable to load scans'));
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
  const ApiException(this.message);

  final String message;

  @override
  String toString() => message;
}
