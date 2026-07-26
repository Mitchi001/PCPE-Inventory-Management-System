import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

class ApiService {
  static const String baseUrl = 'http://192.168.100.6:8000/api';

  String? _cookie;

  Future<void> loadCookie() async {
    final prefs = await SharedPreferences.getInstance();
    _cookie = prefs.getString('session_cookie');
  }

  Future<void> saveCookie(http.Response response) async {
    final rawCookie = response.headers['set-cookie'];
    if (rawCookie == null) return;

    _cookie = rawCookie.split(';').first;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('session_cookie', _cookie!);
  }

  Map<String, String> get headers => {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        if (_cookie != null) 'Cookie': _cookie!,
      };

  Future<Map<String, dynamic>> login(String username, String password) async {
    final response = await http.post(
      Uri.parse('$baseUrl/auth'),
      headers: headers,
      body: jsonEncode({
        'username': username,
        'password': password,
      }),
    );

    await saveCookie(response);

    if (response.statusCode >= 400) {
      throw Exception(jsonDecode(response.body)['error'] ?? 'Login failed');
    }

    return jsonDecode(response.body);
  }

  Future<Map<String, dynamic>> getInventorySessions() async {
    await loadCookie();

    final response = await http.get(
      Uri.parse('$baseUrl/inventory-sessions'),
      headers: headers,
    );

    if (response.statusCode >= 400) {
      throw Exception('Unable to load sessions');
    }

    return jsonDecode(response.body);
  }

  Future<Map<String, dynamic>> joinSession(int sessionId) async {
    await loadCookie();

    final response = await http.post(
      Uri.parse('$baseUrl/inventory-sessions'),
      headers: headers,
      body: jsonEncode({
        'action': 'join',
        'session_id': sessionId,
      }),
    );

    if (response.statusCode >= 400) {
      throw Exception(jsonDecode(response.body)['message'] ?? 'Unable to join session');
    }

    return jsonDecode(response.body);
  }

  Future<Map<String, dynamic>> previewAsset(int sessionId, String qrCode) async {
    await loadCookie();

    final response = await http.post(
      Uri.parse('$baseUrl/inventory-counts'),
      headers: headers,
      body: jsonEncode({
        'action': 'preview',
        'session_id': sessionId,
        'qr_code_string': qrCode,
      }),
    );

    if (response.statusCode >= 400) {
      throw Exception(jsonDecode(response.body)['message'] ?? 'Unable to preview asset');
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
    await loadCookie();

    final response = await http.post(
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
      throw Exception(jsonDecode(response.body)['message'] ?? 'Unable to save scan');
    }

    return jsonDecode(response.body);
  }
}