import 'dart:convert';
import 'dart:math';

import 'package:flutter/material.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api_service.dart';
import 'server_connection_status.dart';

part 'app_theme.dart';
part 'inventory_ui.dart';
part 'helper_scan_ui.dart';
part 'inspector_ui.dart';
part 'technician_ui.dart';
part 'scan_result.dart';

void main() {
  runApp(const PcpeScannerApp());
}

class OfflineScanQueue {
  static Future<String> _storageKey() async {
    final prefs = await SharedPreferences.getInstance();
    final server = await ApiService.currentBaseUrl();
    final owner = prefs.getString('queue_owner_id') ?? 'guest';
    return 'offline_scan_queue:${Uri.encodeComponent(server)}:$owner';
  }

  static Future<List<Map<String, dynamic>>> load() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(await _storageKey());
    if (raw == null || raw.trim().isEmpty) return [];

    try {
      final decoded = jsonDecode(raw);
      if (decoded is! List) return [];

      return decoded
          .whereType<Map>()
          .map((item) => Map<String, dynamic>.from(item))
          .toList();
    } catch (_) {
      return [];
    }
  }

  static Future<void> save(List<Map<String, dynamic>> queue) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(await _storageKey(), jsonEncode(queue));
  }

  static Future<int> count() async {
    return (await load()).length;
  }

  static Future<void> enqueue(Map<String, dynamic> payload) async {
    final queue = await load();
    queue.add(payload);
    await save(queue);
  }
}

class PcpeScannerApp extends StatelessWidget {
  const PcpeScannerApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      debugShowCheckedModeBanner: false,
      title: 'PCPE Scanner',
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: _appPrimary),
        useMaterial3: true,
        scaffoldBackgroundColor: _appBackground,
        appBarTheme: const AppBarTheme(
          backgroundColor: _appPrimary,
          foregroundColor: Colors.white,
        ),
        filledButtonTheme: FilledButtonThemeData(
          style: FilledButton.styleFrom(
            minimumSize: const Size(64, 50),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(999),
            ),
          ),
        ),
        inputDecorationTheme: InputDecorationTheme(
          filled: true,
          fillColor: Colors.white,
          border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
        ),
      ),
      home: const LoginScreen(),
    );
  }
}

String _normalizedRole(Object? role) {
  return role?.toString().trim().toLowerCase() ?? '';
}

bool _isClerkInventoryRole(Object? role) {
  return _normalizedRole(role) == 'clerk inventory';
}

bool _isTechnicianRole(Object? role) {
  return _normalizedRole(role).contains('technician');
}

bool _isInspectorRole(Object? role) {
  return _normalizedRole(role) == 'inspector';
}

const _clerkScanTab = 1;
const _clerkHistoryTab = 2;

NavigationBar _clerkNavigationBar({
  required int selectedIndex,
  required ValueChanged<int> onDestinationSelected,
}) {
  return NavigationBar(
    selectedIndex: selectedIndex,
    onDestinationSelected: onDestinationSelected,
    destinations: const [
      NavigationDestination(
        icon: Icon(Icons.home_outlined),
        selectedIcon: Icon(Icons.home),
        label: 'Home',
      ),
      NavigationDestination(
        icon: Icon(Icons.qr_code_scanner),
        selectedIcon: Icon(Icons.qr_code_scanner),
        label: 'Scan',
      ),
      NavigationDestination(
        icon: Icon(Icons.history),
        selectedIcon: Icon(Icons.history),
        label: 'History',
      ),
    ],
  );
}

NavigationBar _inspectorNavigationBar({
  required int selectedIndex,
  required ValueChanged<int> onDestinationSelected,
}) {
  return NavigationBar(
    selectedIndex: selectedIndex,
    onDestinationSelected: onDestinationSelected,
    destinations: const [
      NavigationDestination(
        icon: Icon(Icons.home_outlined),
        selectedIcon: Icon(Icons.home),
        label: 'Home',
      ),
      NavigationDestination(
        icon: Icon(Icons.assignment_turned_in_outlined),
        selectedIcon: Icon(Icons.assignment_turned_in),
        label: 'Work',
      ),
      NavigationDestination(icon: Icon(Icons.history), label: 'History'),
    ],
  );
}

Future<void> _logout(BuildContext context) async {
  final shouldLogout = await showDialog<bool>(
    context: context,
    builder: (_) => AlertDialog(
      title: const Text('Log Out'),
      content: const Text('Do you want to log out of the scanner app?'),
      actions: [
        TextButton(
          onPressed: () => Navigator.of(context).pop(false),
          child: const Text('Cancel'),
        ),
        FilledButton(
          onPressed: () => Navigator.of(context).pop(true),
          child: const Text('Log Out'),
        ),
      ],
    ),
  );

  if (shouldLogout != true || !context.mounted) return;

  await ApiService().logout();
  if (!context.mounted) return;

  Navigator.of(context).pushAndRemoveUntil(
    MaterialPageRoute(builder: (_) => const LoginScreen()),
    (_) => false,
  );
}

class ServerSettingsDialog extends StatefulWidget {
  const ServerSettingsDialog({super.key, required this.initialUrl});

  final String initialUrl;

  @override
  State<ServerSettingsDialog> createState() => _ServerSettingsDialogState();
}

class _ServerSettingsDialogState extends State<ServerSettingsDialog> {
  late final TextEditingController _urlController;
  bool _testing = false;
  String _message = '';
  bool _messageDanger = false;

  @override
  void initState() {
    super.initState();
    _urlController = TextEditingController(text: widget.initialUrl);
  }

  @override
  void dispose() {
    _urlController.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final normalized = ApiService.normalizeBaseUrl(_urlController.text);
    await ApiService.saveBaseUrl(normalized);
    if (!mounted) return;
    Navigator.of(context).pop(normalized);
  }

  Future<void> _testConnection() async {
    final normalized = ApiService.normalizeBaseUrl(_urlController.text);
    final api = ApiService.withBaseUrl(normalized);
    setState(() {
      _testing = true;
      _message = '';
      _messageDanger = false;
    });

    try {
      final response = await api.health();

      if (!mounted) return;
      setState(() {
        _urlController.text = normalized;
        _message = 'Connected to ${response['app'] ?? 'server'}';
        _messageDanger = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _message = 'Cannot connect. Check IP, port, and Laravel server.';
        _messageDanger = true;
      });
    } finally {
      api.close();
      if (mounted) {
        setState(() => _testing = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Server Settings'),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text(
              'Enter the Laravel API URL used by this scanner app.',
              style: TextStyle(color: Color(0xFF64748B)),
            ),
            const SizedBox(height: 14),
            TextField(
              controller: _urlController,
              keyboardType: TextInputType.url,
              decoration: const InputDecoration(
                labelText: 'API URL',
                prefixIcon: Icon(Icons.link),
                helperText: 'Example: http://192.168.100.6:8000/api',
              ),
            ),
            if (_message.isNotEmpty) ...[
              const SizedBox(height: 12),
              _MessageBox(message: _message, danger: _messageDanger),
            ],
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: _testing ? null : () => Navigator.of(context).pop(),
          child: const Text('Cancel'),
        ),
        OutlinedButton.icon(
          onPressed: _testing ? null : _testConnection,
          icon: _testing
              ? const SizedBox(
                  width: 16,
                  height: 16,
                  child: CircularProgressIndicator(strokeWidth: 2),
                )
              : const Icon(Icons.wifi_tethering),
          label: Text(_testing ? 'Testing' : 'Test'),
        ),
        FilledButton(
          onPressed: _testing ? null : _save,
          child: const Text('Save'),
        ),
      ],
    );
  }
}

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final ApiService _api = ApiService();
  final _formKey = GlobalKey<FormState>();
  final TextEditingController _usernameController = TextEditingController();
  final TextEditingController _passwordController = TextEditingController();

  bool _loading = false;
  bool _showPassword = false;
  String _error = '';
  String _serverUrl = ApiService.defaultBaseUrl;
  bool _serverUrlLoaded = false;
  int _serverCheckRevision = 0;

  @override
  void initState() {
    super.initState();
    _loadServerUrl();
  }

  Future<void> _loadServerUrl() async {
    final url = await ApiService.currentBaseUrl();
    if (!mounted) return;
    setState(() {
      _serverUrl = url;
      _serverUrlLoaded = true;
    });
  }

  @override
  void dispose() {
    _usernameController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  Future<void> _login() async {
    if (_loading) return;
    setState(() => _error = '');
    if (!_formKey.currentState!.validate()) return;

    final username = _usernameController.text.trim();
    final password = _passwordController.text;
    FocusScope.of(context).unfocus();

    setState(() {
      _loading = true;
      _error = '';
    });

    try {
      final response = await _api.login(username, password);
      final user = Map<String, dynamic>.from(response['user'] ?? {});
      final role = user['user_type']?.toString() ?? '';

      if (!mounted) return;

      if (_isClerkInventoryRole(role)) {
        Navigator.of(context).pushReplacement(
          MaterialPageRoute(builder: (_) => ScannerHomeScreen(user: user)),
        );
        return;
      }

      if (_isTechnicianRole(role)) {
        Navigator.of(context).pushReplacement(
          MaterialPageRoute(builder: (_) => TechnicianHomeScreen(user: user)),
        );
        return;
      }

      if (_isInspectorRole(role)) {
        Navigator.of(context).pushReplacement(
          MaterialPageRoute(builder: (_) => InspectorHomeScreen(user: user)),
        );
        return;
      }

      if (!mounted) return;
      setState(() {
        _error =
            'Only Clerk Inventory, Technician, and Inspector accounts can use this scanner app.';
      });
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() => _error = error.message);
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error =
            'Cannot reach the server. Check your connection or server settings, then try again.';
      });
    } finally {
      if (mounted) {
        setState(() => _loading = false);
      }
    }
  }

  Future<void> _openServerSettings() async {
    final updatedUrl = await showDialog<String>(
      context: context,
      builder: (_) => ServerSettingsDialog(initialUrl: _serverUrl),
    );

    if (updatedUrl == null || !mounted) return;

    setState(() {
      _serverUrl = updatedUrl;
      _serverCheckRevision++;
      _error = '';
    });
  }

  @override
  Widget build(BuildContext context) {
    final roundedShape = RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(12),
    );

    return Scaffold(
      backgroundColor: const Color(0xFFF5F3FF),
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
            padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 20),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Card(
                    color: Colors.white,
                    surfaceTintColor: Colors.transparent,
                    margin: EdgeInsets.zero,
                    elevation: 0,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(24),
                      side: const BorderSide(color: Color(0xFFE3DAFF)),
                    ),
                    child: Padding(
                      padding: const EdgeInsets.all(24),
                      child: AutofillGroup(
                        child: Form(
                          key: _formKey,
                          autovalidateMode: AutovalidateMode.onUserInteraction,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              Center(
                                child: Container(
                                  padding: const EdgeInsets.all(16),
                                  decoration: BoxDecoration(
                                    color: _appTint,
                                    borderRadius: BorderRadius.circular(20),
                                  ),
                                  child: const Icon(
                                    Icons.qr_code_scanner,
                                    size: 40,
                                    color: _appPrimary,
                                  ),
                                ),
                              ),
                              const SizedBox(height: 20),
                              const Text(
                                'PCPE Scanner',
                                textAlign: TextAlign.center,
                                style: TextStyle(
                                  fontSize: 26,
                                  fontWeight: FontWeight.w800,
                                  color: _appText,
                                ),
                              ),
                              const SizedBox(height: 8),
                              const Text(
                                'Sign in to access your assigned work.',
                                textAlign: TextAlign.center,
                                style: TextStyle(
                                  color: _appMutedText,
                                  height: 1.5,
                                ),
                              ),
                              const SizedBox(height: 28),
                              TextFormField(
                                controller: _usernameController,
                                enabled: !_loading,
                                autofillHints: const [AutofillHints.username],
                                autocorrect: false,
                                enableSuggestions: false,
                                textInputAction: TextInputAction.next,
                                validator: (value) =>
                                    value == null || value.trim().isEmpty
                                    ? 'Enter your username.'
                                    : null,
                                decoration: const InputDecoration(
                                  labelText: 'Username',
                                  prefixIcon: Icon(Icons.person_outline),
                                ),
                              ),
                              const SizedBox(height: 16),
                              TextFormField(
                                controller: _passwordController,
                                enabled: !_loading,
                                autofillHints: const [AutofillHints.password],
                                autocorrect: false,
                                enableSuggestions: false,
                                obscureText: !_showPassword,
                                textInputAction: TextInputAction.done,
                                onFieldSubmitted: (_) => _login(),
                                validator: (value) =>
                                    value == null || value.isEmpty
                                    ? 'Enter your password.'
                                    : null,
                                decoration: InputDecoration(
                                  labelText: 'Password',
                                  prefixIcon: const Icon(Icons.lock_outline),
                                  suffixIcon: IconButton(
                                    tooltip: _showPassword
                                        ? 'Hide password'
                                        : 'Show password',
                                    onPressed: _loading
                                        ? null
                                        : () => setState(
                                            () =>
                                                _showPassword = !_showPassword,
                                          ),
                                    icon: Icon(
                                      _showPassword
                                          ? Icons.visibility_off_outlined
                                          : Icons.visibility_outlined,
                                    ),
                                  ),
                                ),
                              ),
                              if (_error.isNotEmpty) ...[
                                const SizedBox(height: 16),
                                Semantics(
                                  liveRegion: true,
                                  child: Container(
                                    padding: const EdgeInsets.all(12),
                                    decoration: BoxDecoration(
                                      color: const Color(0xFFFEF2F2),
                                      borderRadius: BorderRadius.circular(12),
                                      border: Border.all(
                                        color: const Color(0xFFFECACA),
                                      ),
                                    ),
                                    child: Text(
                                      _error,
                                      style: const TextStyle(
                                        color: Color(0xFFB91C1C),
                                      ),
                                    ),
                                  ),
                                ),
                              ],
                              const SizedBox(height: 24),
                              FilledButton(
                                style: FilledButton.styleFrom(
                                  backgroundColor: _appPrimary,
                                  foregroundColor: Colors.white,
                                  minimumSize: const Size(64, 52),
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 16,
                                    vertical: 14,
                                  ),
                                  shape: roundedShape,
                                ),
                                onPressed: _loading ? null : _login,
                                child: _loading
                                    ? const Wrap(
                                        alignment: WrapAlignment.center,
                                        crossAxisAlignment:
                                            WrapCrossAlignment.center,
                                        spacing: 10,
                                        runSpacing: 8,
                                        children: [
                                          SizedBox(
                                            width: 18,
                                            height: 18,
                                            child: CircularProgressIndicator(
                                              strokeWidth: 2,
                                              color: _appPrimary,
                                            ),
                                          ),
                                          Text('Signing in...'),
                                        ],
                                      )
                                    : const Text('Sign in'),
                              ),
                              const Padding(
                                padding: EdgeInsets.symmetric(vertical: 24),
                                child: Divider(height: 1, color: _appBorder),
                              ),
                              OutlinedButton(
                                style: OutlinedButton.styleFrom(
                                  foregroundColor: _appPrimary,
                                  minimumSize: const Size(64, 50),
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 12,
                                    vertical: 14,
                                  ),
                                  side: const BorderSide(
                                    color: Color(0xFFD8CFF0),
                                  ),
                                  shape: roundedShape,
                                ),
                                onPressed: _loading
                                    ? null
                                    : () => Navigator.of(context).push(
                                        MaterialPageRoute(
                                          builder: (_) =>
                                              const HelperJoinScreen(),
                                        ),
                                      ),
                                child: const Text(
                                  'Join a scanning session',
                                  textAlign: TextAlign.center,
                                ),
                              ),
                              const SizedBox(height: 10),
                              const Text(
                                'For helpers with an invitation QR code',
                                textAlign: TextAlign.center,
                                style: TextStyle(
                                  color: _appMutedText,
                                  fontSize: 13,
                                  height: 1.5,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 20),
                  if (_serverUrlLoaded)
                    ServerConnectionStatus(
                      key: ValueKey(_serverCheckRevision),
                      baseUrl: _serverUrl,
                      onServerSettings: _openServerSettings,
                      actionsEnabled: !_loading,
                    ),
                  if (!_serverUrlLoaded)
                    Center(
                      child: TextButton.icon(
                        style: TextButton.styleFrom(
                          foregroundColor: _appMutedText,
                        ),
                        onPressed: _loading ? null : _openServerSettings,
                        icon: const Icon(Icons.settings_outlined, size: 18),
                        label: const Text('Server settings'),
                      ),
                    ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class HelperJoinScreen extends StatefulWidget {
  const HelperJoinScreen({super.key});

  @override
  State<HelperJoinScreen> createState() => _HelperJoinScreenState();
}

class _HelperJoinScreenState extends State<HelperJoinScreen> {
  final ApiService _api = ApiService();
  final MobileScannerController _scannerController = MobileScannerController();
  final TextEditingController _sessionQrController = TextEditingController();

  final TextEditingController _helperNameController = TextEditingController();

  bool _scannerOpen = false;
  bool _joining = false;
  String _message = '';
  bool _messageDanger = false;

  @override
  void dispose() {
    _scannerController.dispose();
    _sessionQrController.dispose();
    _helperNameController.dispose();
    super.dispose();
  }

  Future<String> _deviceId() async {
    final prefs = await SharedPreferences.getInstance();
    final existing = prefs.getString('helper_device_id');
    if (existing != null && existing.isNotEmpty) return existing;

    final random = Random.secure();
    final id = List.generate(
      24,
      (_) => random.nextInt(16).toRadixString(16),
    ).join();
    await prefs.setString('helper_device_id', id);
    return id;
  }

  void _handleSessionQrDetection(BarcodeCapture capture) {
    if (_joining) return;

    final value = capture.barcodes
        .map((barcode) => barcode.rawValue?.trim() ?? '')
        .firstWhere((value) => value.isNotEmpty, orElse: () => '');

    if (value.isEmpty || value == _sessionQrController.text.trim()) return;

    setState(() {
      _sessionQrController.text = value;
      _scannerOpen = false;
      _message = 'Invitation detected. Review your assigned scope to join.';
      _messageDanger = false;
    });
    _scannerController.stop();
  }

  Future<void> _join() async {
    final sessionQr = _sessionQrController.text.trim();
    var helperName = _helperNameController.text.trim();

    if (helperName.isEmpty || helperName.length > 120) {
      setState(() { _message = 'Enter your name (up to 120 characters).'; _messageDanger = true; });
      return;
    }
    if (sessionQr.isEmpty) {
      setState(() {
        _message = 'Scan or enter the session QR code first.';
        _messageDanger = true;
      });
      return;
    }

    setState(() {
      _joining = true;
      _message = '';
      _messageDanger = false;
    });

    try {
      final invitation = await _api.previewHelperInvitation(sessionQr);
      if (invitation['requires_helper_name'] != true) {
        helperName = invitation['helper_name']?.toString() ?? helperName;
      }
      if (!mounted) return;
      final confirmed = await showDialog<bool>(context: context, builder: (context) => AlertDialog(
        title: const Text('Join assigned scope'),
        content: Text('Helper: $helperName\nInventory: ${invitation['session_name']}\nHelper session: ${invitation['scope_session_name'] ?? invitation['session_name']}\nAssigned scope: ${invitation['office_name']}\nAccess expires: ${invitation['expires_at']}\n\n${_intValue(invitation['status_id']) == 13 && (invitation['helper_scope_status_id'] == null || _intValue(invitation['helper_scope_status_id']) == 13) ? 'Counting is ongoing.' : 'You can join now. Scanning is available when both the inventory and your helper session are ongoing.'}'),
        actions: [TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Cancel')), FilledButton(onPressed: () => Navigator.pop(context, true), child: const Text('Join'))],
      ));
      if (confirmed != true) return;
      final response = await _api.joinHelperSession(
        sessionQrCode: sessionQr,
        helperName: helperName,
        deviceId: await _deviceId(),
      );
      helperName = response['helper']?['helper_name']?.toString() ?? helperName;
      final token = response['helper_token']?.toString() ?? '';
      final session = Map<String, dynamic>.from(
        response['joined_session'] ?? {},
      );

      if (token.isEmpty || session.isEmpty) {
        throw const ApiException('Unable to read helper session details.');
      }

      final prefs = await SharedPreferences.getInstance();
      await prefs.setString('queue_owner_id', 'helper:${response['helper']['inventory_session_helper_id']}');
      await prefs.setString('helper_token', token);
      await prefs.setString('helper_name', helperName);
      await prefs.setInt(
        'helper_session_id',
        _intValue(session['inventory_count_session_id']),
      );

      if (!mounted) return;
      Navigator.of(context).pushReplacement(
        MaterialPageRoute(
          builder: (_) => AssetScannerScreen(
            session: session,
            helperToken: token,
            helperName: helperName,
          ),
        ),
      );
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() {
        _message = error.message;
        _messageDanger = true;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _message = 'Unable to join session. ${error.toString()}';
        _messageDanger = true;
      });
    } finally {
      if (mounted) {
        setState(() => _joining = false);
      }
    }
  }

  Future<void> _toggleScanner() async {
    if (_scannerOpen) {
      await _scannerController.stop();
      if (!mounted) return;
      setState(() => _scannerOpen = false);
      return;
    }

    setState(() => _scannerOpen = true);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        title: const Text('Join as Helper'),
        backgroundColor: const Color(0xFF3B1F82),
        foregroundColor: Colors.white,
      ),
      body: ListView(
        padding: const EdgeInsets.all(18),
        children: [
          Card(
            elevation: 0,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(16),
              side: const BorderSide(color: Color(0xFFE2E8F0)),
            ),
            child: const Padding(
              padding: EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Enter your name and scan the scope QR',
                    style: TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w800,
                      color: Color(0xFF1E293B),
                    ),
                  ),
                  SizedBox(height: 6),
                  Text(
                    'Enter your own name, then scan the office QR shared by your clerk. Confirm the inventory and session scope before joining.',
                    style: TextStyle(color: Color(0xFF64748B)),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 14),
          TextField(
            controller: _helperNameController,
            enabled: !_joining,
            maxLength: 120,
            textCapitalization: TextCapitalization.words,
            decoration: const InputDecoration(labelText: 'Your name', hintText: 'Enter your full name', border: OutlineInputBorder()),
          ),
          const SizedBox(height: 14),
          if (_scannerOpen)
            ClipRRect(
              borderRadius: BorderRadius.circular(18),
              child: SizedBox(
                height: 280,
                child: MobileScanner(
                  controller: _scannerController,
                  onDetect: _handleSessionQrDetection,
                ),
              ),
            )
          else
            _ScannerClosedCard(onOpen: _toggleScanner),
          const SizedBox(height: 14),
          TextField(
            controller: _sessionQrController,
            decoration: const InputDecoration(
              labelText: 'Helper invitation QR',
              prefixIcon: Icon(Icons.qr_code_2),
              helperText: 'Use the scoped invitation issued by your clerk.',
            ),
          ),
          const SizedBox(height: 12),
          if (_message.isNotEmpty) ...[
            const SizedBox(height: 12),
            _MessageBox(message: _message, danger: _messageDanger),
          ],
          const SizedBox(height: 18),
          FilledButton.icon(
            onPressed: _joining ? null : _join,
            icon: _joining
                ? const SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      color: Colors.white,
                    ),
                  )
                : const Icon(Icons.login),
            label: Text(_joining ? 'Joining...' : 'Review invitation'),
            style: FilledButton.styleFrom(
              padding: const EdgeInsets.symmetric(vertical: 14),
            ),
          ),
        ],
      ),
    );
  }
}

class InspectorInspectionScreen extends StatefulWidget {
  const InspectorInspectionScreen({super.key, required this.detail, this.api});

  final Map<String, dynamic> detail;
  final ApiService? api;

  @override
  State<InspectorInspectionScreen> createState() =>
      _InspectorInspectionScreenState();
}

class _InspectorInspectionScreenState extends State<InspectorInspectionScreen> {
  late final ApiService _api = widget.api ?? ApiService();
  final MobileScannerController _scannerController = MobileScannerController();
  final TextEditingController _qrController = TextEditingController();
  final TextEditingController _locationController = TextEditingController();
  final TextEditingController _findingsController = TextEditingController();
  final TextEditingController _unserviceableReasonController =
      TextEditingController();
  final TextEditingController _remarksController = TextEditingController();

  late Map<String, dynamic> _assignment;
  late Map<String, dynamic> _asset;
  late List<Map<String, dynamic>> _groupAssets;
  late List<Map<String, dynamic>> _conditions;
  late List<Map<String, dynamic>> _previousInspections;
  late List<Map<String, dynamic>> _maintenanceHistory;
  String _conditionId = '';
  bool _assetScanned = false;
  bool _identityVerified = false;
  bool _locationVerified = false;
  bool _conditionVerified = false;
  bool _scannerOpen = false;
  bool _scannerPaused = false;
  bool _saving = false;
  String _message = '';
  bool _messageDanger = false;
  _ScanResult? _scanResult;

  @override
  void initState() {
    super.initState();
    _assignment = Map<String, dynamic>.from(widget.detail['assignment'] ?? {});
    _asset = Map<String, dynamic>.from(widget.detail['asset'] ?? {});
    _groupAssets = (widget.detail['group_assets'] as List? ?? [])
        .whereType<Map>()
        .map((item) => Map<String, dynamic>.from(item))
        .toList();
    _conditions = (widget.detail['conditions'] as List? ?? [])
        .whereType<Map>()
        .map((item) => Map<String, dynamic>.from(item))
        .toList();
    _previousInspections =
        (widget.detail['previous_inspections'] as List? ?? [])
            .whereType<Map>()
            .map((item) => Map<String, dynamic>.from(item))
            .toList();
    _maintenanceHistory = (widget.detail['maintenance_history'] as List? ?? [])
        .whereType<Map>()
        .map((item) => Map<String, dynamic>.from(item))
        .toList();
    if (_conditions.isEmpty) {
      _conditions = [
        {'condition_rate_id': 1, 'condition_label': 'New'},
        {'condition_rate_id': 2, 'condition_label': 'Good'},
        {'condition_rate_id': 3, 'condition_label': 'Fair'},
        {'condition_rate_id': 4, 'condition_label': 'Poor'},
        {'condition_rate_id': 5, 'condition_label': 'Unserviceable'},
      ];
    }
    _conditionId =
        (_asset['condition_rate_id'] ?? _conditions.first['condition_rate_id'])
            .toString();
    _locationController.text = _asset['current_location']?.toString() ?? '';
    if (_isRegistrationInspection) {
      _assetScanned = true;
      _identityVerified = true;
    }
  }

  bool get _isRegistrationInspection =>
      (_asset['registration_status']?.toString() ?? '') == 'Pending Inspection';

  @override
  void dispose() {
    _scannerController.dispose();
    if (widget.api == null) _api.close();
    _qrController.dispose();
    _locationController.dispose();
    _findingsController.dispose();
    _unserviceableReasonController.dispose();
    _remarksController.dispose();
    super.dispose();
  }

  Future<void> _openScanner() async {
    setState(() {
      _scannerOpen = true;
      _scannerPaused = false;
      _scanResult = null;
    });
    try {
      await _scannerController.start();
    } catch (_) {}
  }

  Future<void> _closeScanner() async {
    try {
      await _scannerController.stop();
    } catch (_) {}
    if (!mounted) return;
    setState(() {
      _scannerOpen = false;
      _scannerPaused = false;
    });
  }

  Future<void> _toggleScannerPause() async {
    try {
      if (_scannerPaused) {
        await _scannerController.start();
      } else {
        await _scannerController.pause();
      }
    } catch (_) {}
    if (mounted) setState(() => _scannerPaused = !_scannerPaused);
  }

  Future<void> _verifyQr([String? value]) async {
    final qr = (value ?? _qrController.text).trim();
    if (qr.isEmpty || _saving) {
      setState(() {
        _message = 'Scan or enter the assigned asset QR/property number.';
        _messageDanger = true;
        _scanResult = _ScanResult.warning(
          title: 'Asset QR Required',
          message: _message,
        );
      });
      return;
    }

    setState(() {
      _saving = true;
      _message = '';
      _messageDanger = false;
      _scanResult = null;
    });

    try {
      final response = await _api.scanInspectionAsset(
        assignmentId: _intValue(_assignment['inspection_assignment_id']),
        qrCode: qr,
      );
      if (!mounted) return;
      await _scannerController.stop();
      if (!mounted) return;
      setState(() {
        _qrController.text = qr;
        _assetScanned = response['assigned_to_inspector'] == true;
        _identityVerified = _assetScanned;
        _scannerOpen = false;
        _message = response['message']?.toString() ?? 'Asset verified.';
        _messageDanger = response['assigned_to_inspector'] != true;
        _scanResult = response['assigned_to_inspector'] == true
            ? _ScanResult.success(title: 'Asset Verified', message: _message)
            : _ScanResult.danger(title: 'Wrong Asset', message: _message);
      });
    } on ApiException catch (error) {
      if (!mounted) return;
      try {
        await _scannerController.stop();
      } catch (_) {}
      if (!mounted) return;
      setState(() {
        _assetScanned = false;
        _identityVerified = false;
        _scannerOpen = false;
        _scannerPaused = false;
        _message = error.message;
        _messageDanger = true;
        _scanResult = _ScanResult.danger(
          title: 'Verification Failed',
          message: error.message,
        );
      });
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _submit() async {
    final findings = _findingsController.text.trim();
    final unserviceableReason = _unserviceableReasonController.text.trim();
    if (_intValue(_conditionId) >= 5 && unserviceableReason.isEmpty) {
      setState(() {
        _message = 'Explain why the asset is unserviceable.';
        _messageDanger = true;
      });
      return;
    }
    final remarks = _remarksController.text.trim();
    final isRegistration = _isRegistrationInspection;
    final isApproved =
        _identityVerified && _locationVerified && _conditionVerified;

    if (!_assetScanned && !isRegistration) {
      setState(() {
        _message = 'Verify the assigned asset QR before submitting.';
        _messageDanger = true;
        _scanResult = _ScanResult.warning(
          title: 'Asset Scan Required',
          message: _message,
        );
      });
      return;
    }
    if (findings.isEmpty) {
      setState(() {
        _message = 'Findings are required.';
        _messageDanger = true;
        _scanResult = _ScanResult.warning(
          title: 'Findings Required',
          message: _message,
        );
      });
      return;
    }
    if (isRegistration && !isApproved && remarks.isEmpty) {
      setState(() {
        _message =
            'Remarks are required when returning an asset for correction.';
        _messageDanger = true;
        _scanResult = _ScanResult.warning(
          title: 'Remarks Required',
          message: _message,
        );
      });
      return;
    }

    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Review inspection'),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                isApproved
                    ? 'All verification checks are marked.'
                    : 'Some verification checks are not marked. This result will include exceptions.',
              ),
              if (isRegistration && _groupAssets.length > 1)
                Text(
                  'This result applies to all ${_groupAssets.length} assets in this delivery group.',
                ),
              _InspectionFact('Asset', _asset['asset_name']),
              _InspectionFact(
                'Observed location',
                _locationController.text.trim(),
              ),
              _InspectionFact(
                'Observed condition',
                _conditions.firstWhere(
                  (item) =>
                      item['condition_rate_id'].toString() == _conditionId,
                  orElse: () => {},
                )['condition_label'],
              ),
              _InspectionFact('Findings', findings),
              if (unserviceableReason.isNotEmpty)
                _InspectionFact('Unserviceable reason', unserviceableReason),
              if (remarks.isNotEmpty) _InspectionFact('Remarks', remarks),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Back to editing'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: const Text('Submit'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;

    setState(() {
      _saving = true;
      _scanResult = null;
    });
    try {
      final response = await _api.submitInspection(
        assignmentId: _intValue(_assignment['inspection_assignment_id']),
        inspectionDate: _todayDateString(),
        observedLocation: _locationController.text.trim(),
        observedConditionRateId: _intValue(_conditionId),
        identityVerified: _identityVerified,
        locationVerified: _locationVerified,
        conditionVerified: _conditionVerified,
        findings: findings,
        unserviceableReason: unserviceableReason,
        remarks: remarks,
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            response['message']?.toString() ?? 'Inspection submitted.',
          ),
        ),
      );
      Navigator.of(context).pop(true);
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() {
        _message = error.message;
        _messageDanger = true;
        _scanResult = _ScanResult.danger(
          title: 'Submission Failed',
          message: error.message,
        );
      });
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Widget _buildQrVerificationSection() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const SizedBox(height: 16),
        if (_scannerOpen)
          Card(
            clipBehavior: Clip.antiAlias,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(18),
            ),
            child: SizedBox(
              height: 300,
              child: Stack(
                children: [
                  MobileScanner(
                    controller: _scannerController,
                    onDetect: (capture) {
                      if (_scannerPaused || _saving) return;
                      String? code;
                      for (final barcode in capture.barcodes) {
                        final value = barcode.rawValue;
                        if (value != null && value.trim().isNotEmpty) {
                          code = value;
                          break;
                        }
                      }
                      if (code == null || code.trim().isEmpty) return;
                      _scannerController.pause();
                      setState(() => _scannerPaused = true);
                      _verifyQr(code);
                    },
                  ),
                  const _ScanFrameOverlay(),
                  Positioned(
                    left: 12,
                    right: 12,
                    bottom: 12,
                    child: _ScannerControlBar(
                      paused: _scannerPaused,
                      onToggleTorch: _scannerController.toggleTorch,
                      onSwitchCamera: _scannerController.switchCamera,
                      onTogglePause: _toggleScannerPause,
                      onClose: _closeScanner,
                    ),
                  ),
                ],
              ),
            ),
          )
        else
          _ScannerClosedCard(
            onOpen: _openScanner,
            title: 'Asset QR Scanner',
            subtitle: 'Scan the assigned asset tag or enter the code below.',
            buttonLabel: 'Scan',
          ),
        const SizedBox(height: 12),
        TextField(
          controller: _qrController,
          decoration: InputDecoration(
            labelText: 'Enter asset QR or property number',
            prefixIcon: const Icon(Icons.qr_code),
            suffixIcon: IconButton(
              onPressed: _saving ? null : () => _verifyQr(),
              icon: const Icon(Icons.check_circle_outline),
            ),
          ),
          onSubmitted: (_) => _verifyQr(),
        ),
        if (_scanResult != null) ...[
          const SizedBox(height: 12),
          _ScanResultCard(result: _scanResult!),
        ] else if (_message.isNotEmpty) ...[
          const SizedBox(height: 12),
          _MessageBox(message: _message, danger: _messageDanger),
        ],
        const SizedBox(height: 16),
        FilledButton.icon(
          onPressed: _saving ? null : () => _verifyQr(),
          icon: _saving
              ? const SizedBox(
                  width: 18,
                  height: 18,
                  child: CircularProgressIndicator(
                    strokeWidth: 2,
                    color: Colors.white,
                  ),
                )
              : Icon(Icons.qr_code_scanner),
          label: Text(_saving ? 'Verifying' : 'Verify Assigned Asset'),
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final title = _asset['asset_name']?.toString() ?? 'Asset Inspection';
    return _InventoryPage(
      child: Scaffold(
        appBar: AppBar(title: Text(title)),
        body: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            const _InspectionHeading('1. Verify asset'),
            _InspectorAssetSummary(asset: _asset),
            const SizedBox(height: 12),
            _InspectorAssignmentSummary(assignment: _assignment),
            if (_isRegistrationInspection) ...[
              const SizedBox(height: 12),
              const _MessageBox(
                message:
                    'Review this new delivery by supplier or PO, then confirm the observed location, condition, and findings.',
              ),
            ] else ...[
              const SizedBox(height: 12),
              const _MessageBox(
                message:
                    'Scan the assigned asset first, then confirm the observed location, condition, and findings.',
              ),
            ],
            if ((_asset['registration_correction_note']?.toString() ?? '')
                .isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 12),
                child: _MessageBox(
                  message:
                      "Custodian note: ${_asset['registration_correction_note']}",
                ),
              ),
            if (_groupAssets.length > 1) ...[
              const SizedBox(height: 12),
              _InspectorDeliveryAssetsSection(assets: _groupAssets),
            ],
            ...[
              const SizedBox(height: 12),
              _InspectorHistorySection(
                previousInspections: _previousInspections,
                maintenanceHistory: _maintenanceHistory,
              ),
            ],
            if (!_isRegistrationInspection) ...[
              _buildQrVerificationSection(),
              const SizedBox(height: 14),
            ] else
              const SizedBox(height: 14),
            ...[
              const _InspectionHeading('2. Record findings'),
              DropdownButtonFormField<String>(
                initialValue: _conditionId,
                decoration: const InputDecoration(
                  labelText: 'Observed Condition',
                  prefixIcon: Icon(Icons.fact_check_outlined),
                ),
                items: _conditions
                    .map(
                      (condition) => DropdownMenuItem(
                        value: condition['condition_rate_id'].toString(),
                        child: Text(
                          condition['condition_label']?.toString() ?? '-',
                        ),
                      ),
                    )
                    .toList(),
                onChanged: _saving
                    ? null
                    : (value) => setState(() {
                        _conditionId = value ?? _conditionId;
                        if (_intValue(_conditionId) < 5) {
                          _unserviceableReasonController.clear();
                        }
                      }),
              ),
              const SizedBox(height: 14),
              TextField(
                controller: _locationController,
                enabled: !_saving,
                decoration: const InputDecoration(
                  labelText: 'Actual Location',
                  prefixIcon: Icon(Icons.location_on_outlined),
                ),
              ),
              const SizedBox(height: 12),
              CheckboxListTile(
                value: _identityVerified,
                onChanged: _isRegistrationInspection && !_saving
                    ? (value) =>
                          setState(() => _identityVerified = value ?? false)
                    : null,
                title: Text(
                  _isRegistrationInspection
                      ? 'Identity verified'
                      : 'Identity verified by asset scan',
                ),
                subtitle: Text(
                  _isRegistrationInspection
                      ? 'Confirmed from supplier/PO delivery documents and physical items.'
                      : (_assetScanned
                            ? 'The scanned code matches this assignment.'
                            : 'Scan the assigned QR or property number first.'),
                ),
                controlAffinity: ListTileControlAffinity.leading,
              ),
              CheckboxListTile(
                value: _locationVerified,
                onChanged: _saving
                    ? null
                    : (value) =>
                          setState(() => _locationVerified = value ?? false),
                title: const Text('Location verified'),
                controlAffinity: ListTileControlAffinity.leading,
              ),
              CheckboxListTile(
                value: _conditionVerified,
                onChanged: _saving
                    ? null
                    : (value) =>
                          setState(() => _conditionVerified = value ?? false),
                title: const Text('Condition verified'),
                controlAffinity: ListTileControlAffinity.leading,
              ),
              const SizedBox(height: 10),
              if (_intValue(_conditionId) >= 5) ...[
                TextField(
                  controller: _unserviceableReasonController,
                  enabled: !_saving,
                  minLines: 3,
                  maxLines: 5,
                  maxLength: 2000,
                  decoration: const InputDecoration(
                    labelText: 'Reason for unserviceable condition *',
                    hintText:
                        'Describe the defect and why the asset cannot be used.',
                    alignLabelWithHint: true,
                  ),
                ),
                const SizedBox(height: 12),
              ],
              TextField(
                controller: _findingsController,
                enabled: !_saving,
                minLines: 3,
                maxLines: 5,
                decoration: const InputDecoration(
                  labelText: 'Findings',
                  alignLabelWithHint: true,
                ),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: _remarksController,
                enabled: !_saving,
                minLines: 3,
                maxLines: 5,
                decoration: const InputDecoration(
                  labelText: 'Remarks',
                  alignLabelWithHint: true,
                ),
              ),
              const SizedBox(height: 18),
              const _InspectionHeading('3. Review and submit'),
              if (_message.isNotEmpty) ...[
                _MessageBox(message: _message, danger: _messageDanger),
                const SizedBox(height: 12),
              ],
              FilledButton.icon(
                onPressed: _saving ? null : _submit,
                icon: _saving
                    ? const SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Icon(Icons.send),
                label: Text(_saving ? 'Submitting' : 'Review inspection'),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _InspectorDeliveryAssetsSection extends StatelessWidget {
  const _InspectorDeliveryAssetsSection({required this.assets});

  final List<Map<String, dynamic>> assets;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Delivery Assets',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            const SizedBox(height: 8),
            ...assets.map((asset) {
              final propertyNumber =
                  asset['property_number']?.toString() ??
                  'Asset #${asset['asset_id']}';
              final name = asset['asset_name']?.toString() ?? 'Unnamed Asset';
              final serial = asset['serial_number']?.toString() ?? '';
              return ListTile(
                dense: true,
                contentPadding: EdgeInsets.zero,
                leading: const Icon(Icons.inventory_2_outlined),
                title: Text(propertyNumber),
                subtitle: Text(
                  [name, if (serial.isNotEmpty) 'SN: $serial'].join(' - '),
                ),
              );
            }),
          ],
        ),
      ),
    );
  }
}

class ScannerHomeScreen extends StatefulWidget {
  const ScannerHomeScreen({super.key, required this.user, this.api});

  final Map<String, dynamic> user;
  final ApiService? api;

  @override
  State<ScannerHomeScreen> createState() => _ScannerHomeScreenState();
}

class _ScannerHomeScreenState extends State<ScannerHomeScreen>
    with WidgetsBindingObserver {
  late final ApiService _api = widget.api ?? ApiService();
  final ScrollController _scrollController = ScrollController();

  Map<String, dynamic>? _inventory;
  bool _loadingInventory = false;
  String _assignmentState = 'none';
  String _assignmentMessage =
      'Check your main inventory assignment in the web dashboard.';
  String _inventoryError = '';
  int _selectedIndex = 0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _loadInventory();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _scrollController.dispose();
    if (widget.api == null) _api.close();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed &&
        ModalRoute.of(context)?.isCurrent != false) {
      _loadInventory();
    }
  }

  void _scrollHomeToTop() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted || !_scrollController.hasClients) return;

      _scrollController.animateTo(
        0,
        duration: const Duration(milliseconds: 300),
        curve: Curves.easeOutCubic,
      );
    });
  }

  Future<void> _loadInventory() async {
    if (_loadingInventory) return;
    setState(() {
      _loadingInventory = true;
      _inventoryError = '';
    });

    try {
      final response = await _api.getScannerInventory();
      final inventory = _scannerInventoryFromResponse(response);

      if (!mounted) return;
      setState(() {
        _inventory = inventory;
        _assignmentState = response['assignment_state']?.toString() ?? 'none';
        _assignmentMessage =
            response['message']?.toString() ??
            'Check your main inventory assignment in the web dashboard.';
      });
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() {
        _inventory = null;
        _inventoryError = error.message;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _inventory = null;
        _inventoryError =
            'Cannot load your assigned inventory. Check your connection and try again.';
      });
    } finally {
      if (mounted) {
        setState(() => _loadingInventory = false);
      }
    }
  }

  String get _fullName {
    final first = widget.user['first_name']?.toString() ?? '';
    final last = widget.user['last_name']?.toString() ?? '';
    final name = '$first $last'.trim();
    return name.isEmpty ? widget.user['username']?.toString() ?? 'Clerk' : name;
  }

  Future<void> _openAssetScanner() async {
    if (_loadingInventory) return;
    await _loadInventory();
    if (!mounted) return;
    if (_inventory == null || !_sessionCanScan(_inventory!)) {
      setState(() => _selectedIndex = 0);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            _inventory == null
                ? (_inventoryError.isNotEmpty
                      ? _inventoryError
                      : _assignmentMessage)
                : _sessionScanHint(_inventory!),
          ),
        ),
      );
      return;
    }

    Navigator.of(context)
        .push(
          MaterialPageRoute(
            builder: (_) => AssetScannerScreen(
              session: _inventory!,
              api: widget.api,
              selectedNavIndex: _clerkScanTab,
            ),
          ),
        )
        .then((_) {
          if (!mounted) return;
          setState(() => _selectedIndex = 0);
          _scrollHomeToTop();
          _loadInventory();
        });
  }

  void _openRecentScans() {
    if (_loadingInventory) return;
    if (_inventory == null) {
      setState(() => _selectedIndex = 0);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            _inventoryError.isNotEmpty ? _inventoryError : _assignmentMessage,
          ),
        ),
      );
      return;
    }

    Navigator.of(context)
        .push(
          MaterialPageRoute(
            builder: (_) => RecentScansScreen(
              session: _inventory!,
              api: widget.api,
              selectedNavIndex: _clerkHistoryTab,
            ),
          ),
        )
        .then((_) {
          if (!mounted) return;
          setState(() => _selectedIndex = 0);
          _scrollHomeToTop();
          _loadInventory();
        });
  }

  void _handleNavigation(int index) {
    if (_loadingInventory && index != 0) return;
    if (index == 0) {
      setState(() => _selectedIndex = 0);
      _scrollHomeToTop();
      return;
    }

    setState(() => _selectedIndex = index);

    switch (index) {
      case _clerkScanTab:
        _openAssetScanner();
        break;
      case _clerkHistoryTab:
        _openRecentScans();
        break;
    }
  }

  @override
  Widget build(BuildContext context) {
    final session = _inventory;
    return _InventoryPage(
      child: Scaffold(
        backgroundColor: _appBackground,
        appBar: AppBar(
          title: const Text('Inventory'),
          actions: [
            IconButton(
              onPressed: () => _logout(context),
              icon: const Icon(Icons.logout),
              tooltip: 'Log out',
            ),
          ],
        ),
        bottomNavigationBar: _clerkNavigationBar(
          selectedIndex: _selectedIndex,
          onDestinationSelected: _handleNavigation,
        ),
        body: RefreshIndicator(
          onRefresh: _loadInventory,
          child: ListView(
            controller: _scrollController,
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.all(20),
            children: [
              Text(
                'Hello, $_fullName',
                style: const TextStyle(
                  fontSize: 24,
                  fontWeight: FontWeight.w800,
                  color: _appText,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                widget.user['user_type']?.toString() ?? 'Clerk Inventory',
                style: const TextStyle(color: _appMutedText),
              ),
              const SizedBox(height: 24),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(20),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Row(
                        children: [
                          const Expanded(
                            child: Text(
                              'Assigned inventory',
                              style: TextStyle(
                                fontWeight: FontWeight.w700,
                                color: _appMutedText,
                              ),
                            ),
                          ),
                          IconButton(
                            onPressed: _loadingInventory
                                ? null
                                : _loadInventory,
                            tooltip: 'Refresh inventory',
                            icon: const Icon(Icons.refresh),
                          ),
                        ],
                      ),
                      if (_loadingInventory) const LinearProgressIndicator(),
                      if (_inventoryError.isNotEmpty) ...[
                        const SizedBox(height: 12),
                        _MessageBox(message: _inventoryError, danger: true),
                      ],
                      if (session != null) ...[
                        const SizedBox(height: 8),
                        _SessionSummary(session: session, showProgress: true),
                        const SizedBox(height: 20),
                        if (_sessionCanScan(session))
                          FilledButton.icon(
                            onPressed: _loadingInventory
                                ? null
                                : _openAssetScanner,
                            icon: const Icon(Icons.qr_code_scanner),
                            label: const Text('Start scanning'),
                          )
                        else
                          Text(
                            _sessionScanHint(session),
                            style: const TextStyle(color: _appMutedText),
                          ),
                        const SizedBox(height: 12),
                        const Text(
                          'Inventory is assigned automatically. Manage it in the web dashboard.',
                          style: TextStyle(color: _appMutedText, fontSize: 13),
                        ),
                      ] else if (!_loadingInventory &&
                          _inventoryError.isEmpty) ...[
                        const SizedBox(height: 12),
                        Text(
                          _assignmentState == 'ambiguous'
                              ? 'Inventory assignment needs attention'
                              : 'No active inventory assigned',
                          style: const TextStyle(
                            fontSize: 20,
                            fontWeight: FontWeight.w800,
                            color: _appText,
                          ),
                        ),
                        const SizedBox(height: 8),
                        Text(
                          _assignmentMessage,
                          style: const TextStyle(color: _appMutedText),
                        ),
                        const SizedBox(height: 20),
                        FilledButton(
                          onPressed: _loadInventory,
                          child: const Text('Refresh assignment'),
                        ),
                      ],
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 16),
              _HomeActionCard(
                icon: Icons.history,
                title: 'Scan history',
                subtitle:
                    'Review inventory scans and uploads from this device.',
                onTap: _openRecentScans,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class TechnicianMaintenanceScanScreen extends StatefulWidget {
  const TechnicianMaintenanceScanScreen({
    super.key,
    this.api,
    this.expectedLog,
  });
  final ApiService? api;
  final Map<String, dynamic>? expectedLog;

  @override
  State<TechnicianMaintenanceScanScreen> createState() =>
      _TechnicianMaintenanceScanScreenState();
}

class _TechnicianMaintenanceScanScreenState
    extends State<TechnicianMaintenanceScanScreen> {
  late final ApiService _api = widget.api ?? ApiService();
  final MobileScannerController _scannerController = MobileScannerController();
  final TextEditingController _qrController = TextEditingController();
  final ScrollController _scrollController = ScrollController();
  final GlobalKey _resultKey = GlobalKey();

  bool _scannerOpen = false;
  bool _scannerPaused = false;
  bool _cameraBusy = false;
  bool _verifying = false;
  String _message = '';
  bool _messageDanger = false;
  _ScanResult? _scanResult;
  Map<String, dynamic>? _match;
  Map<String, dynamic>? _assetDetails;
  Map<String, dynamic>? _maintenanceCandidate;
  late String _scanMode = widget.expectedLog == null
      ? 'details'
      : 'maintenance';

  @override
  void dispose() {
    _scannerController.dispose();
    if (widget.api == null) _api.close();
    _qrController.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  void _scrollToResult() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final context = _resultKey.currentContext;
      if (context == null) return;

      Scrollable.ensureVisible(
        context,
        duration: const Duration(milliseconds: 350),
        curve: Curves.easeOutCubic,
        alignment: 0.08,
      );
    });
  }

  void _handleTechnicianNavigation(int index) {
    if (index != 1 && !_verifying) Navigator.of(context).pop(index);
  }

  Future<void> _openScanner() async {
    if (_cameraBusy || _verifying) return;
    setState(() {
      _scannerOpen = true;
      _scannerPaused = false;
      _message = '';
      _messageDanger = false;
      _scanResult = null;
    });
  }

  Future<void> _closeScanner() async {
    if (_cameraBusy) return;
    setState(() => _cameraBusy = true);
    try {
      await _scannerController.stop();
    } catch (_) {
      // The scanner may already be stopped by the browser.
    }
    if (!mounted) return;
    setState(() {
      _scannerOpen = false;
      _scannerPaused = false;
      _cameraBusy = false;
    });
  }

  Future<void> _toggleScannerPause() async {
    if (_cameraBusy) return;
    setState(() => _cameraBusy = true);
    try {
      if (_scannerPaused) {
        await _scannerController.start();
      } else {
        await _scannerController.pause();
      }
      if (!mounted) return;
      setState(() => _scannerPaused = !_scannerPaused);
    } catch (_) {
      if (!mounted) return;
    } finally {
      if (mounted) {
        setState(() => _cameraBusy = false);
      }
    }
  }

  Future<void> _verify([String? rawValue]) async {
    if (_verifying) return;
    final qrValue = (rawValue ?? _qrController.text).trim();
    if (qrValue.isEmpty) {
      setState(() {
        _message = 'Scan a QR code or enter a property number.';
        _messageDanger = true;
        _scanResult = _ScanResult.warning(
          title: 'QR Required',
          message: _message,
        );
      });
      return;
    }

    _qrController.text = qrValue;
    setState(() {
      _verifying = true;
      _message = '';
      _messageDanger = false;
      _scanResult = null;
      _match = null;
      _assetDetails = null;
      _maintenanceCandidate = null;
    });

    try {
      if (_scannerOpen) await _closeScanner();
      if (!mounted) return;
      final response = _scanMode == 'details'
          ? await _api.previewMaintenanceAssetScan(qrCode: qrValue)
          : await _api.verifyMaintenanceAssetScan(
              qrCode: qrValue,
              maintenanceLogId: widget.expectedLog == null
                  ? null
                  : _intValue(widget.expectedLog!['maintenance_log_id']),
            );
      if (!mounted) return;
      if (widget.expectedLog != null &&
          response['matched'] == true &&
          (_intValue(response['maintenance_log']?['maintenance_log_id']) !=
                  _intValue(widget.expectedLog!['maintenance_log_id']) ||
              _intValue(response['asset']?['asset_id']) !=
                  _intValue(widget.expectedLog!['asset_id']))) {
        throw const ApiException(
          'The scanned asset does not match this maintenance job.',
        );
      }
      setState(() {
        final responseAsset = response['asset'];
        final assetMap = responseAsset is Map
            ? Map<String, dynamic>.from(responseAsset)
            : null;
        final canCreateMaintenance =
            widget.expectedLog == null &&
            _scanMode == 'maintenance' &&
            response['can_create_maintenance'] == true;
        final reason = response['reason']?.toString() ?? '';

        _assetDetails = _scanMode == 'details' && response['asset'] is Map
            ? assetMap
            : null;
        _maintenanceCandidate = canCreateMaintenance ? assetMap : null;
        _match = _scanMode == 'maintenance' && response['matched'] == true
            ? response
            : null;
        _scannerOpen = false;
        if (_scanMode == 'details' && response['matched'] == true) {
          _message = '';
          _messageDanger = false;
          _scanResult = _ScanResult.success(
            title: 'Asset Found',
            message: 'Asset details loaded.',
          );
        } else {
          _message =
              response['message']?.toString() ??
              (_scanMode == 'details'
                  ? 'Unable to load asset details.'
                  : 'Scanned asset matches assigned maintenance.');
          _messageDanger =
              _scanMode == 'details' ||
              (_scanMode == 'maintenance' &&
                  response['matched'] != true &&
                  reason != 'no_active_maintenance');
          if (_scanMode == 'maintenance' && response['matched'] == true) {
            _scanResult = _ScanResult.success(
              title: 'Maintenance Matched',
              message: _message,
            );
          } else if (_scanMode == 'maintenance' &&
              reason == 'no_active_maintenance') {
            _scanResult = _ScanResult.warning(
              title: 'No Active Maintenance',
              message: _message,
              detail: canCreateMaintenance
                  ? 'You can start a repair or checkup for this asset.'
                  : null,
            );
          } else {
            _scanResult = _ScanResult.danger(
              title: _scanMode == 'details'
                  ? 'Asset Not Found'
                  : 'Maintenance Not Matched',
              message: _message,
            );
          }
        }
      });
      _scrollToResult();
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _match = null;
        _assetDetails = null;
        _maintenanceCandidate = null;
        _message = (error is ApiException
            ? error.message
            : 'Unable to connect. Please retry.');
        _messageDanger = true;
        _scanResult = _ScanResult.danger(
          title: 'Scan Failed',
          message: (error is ApiException
              ? error.message
              : 'Unable to connect. Please retry.'),
        );
      });
    } finally {
      if (mounted) {
        setState(() => _verifying = false);
      }
    }
  }

  Future<void> _startMatchedWork() async {
    if (_verifying) return;
    final log = _match?['maintenance_log'];
    if (log is! Map) return;

    final logId = _intValue(log['maintenance_log_id']);
    if (logId <= 0) return;

    setState(() {
      _verifying = true;
      _scanResult = null;
    });
    try {
      await _api.updateMaintenanceStatus(
        maintenanceLogId: logId,
        status: 'ongoing',
      );
      if (!mounted) return;
      setState(() {
        _message = 'Maintenance started.';
        _messageDanger = false;
        _scanResult = _ScanResult.success(
          title: 'Maintenance Started',
          message: _message,
        );
        _match = {
          ...?_match,
          'maintenance_log': {
            ...Map<String, dynamic>.from(log),
            'maintenance_status': 'ongoing',
          },
          'can_start': false,
          'can_resolve': true,
        };
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _message = (error is ApiException
            ? error.message
            : 'Unable to connect. Please retry.');
        _messageDanger = true;
        _scanResult = _ScanResult.danger(
          title: 'Unable to Start',
          message: (error is ApiException
              ? error.message
              : 'Unable to connect. Please retry.'),
        );
      });
    } finally {
      if (mounted) {
        setState(() => _verifying = false);
      }
    }
  }

  Future<void> _createMaintenanceFromScan(String maintenanceType) async {
    if (_verifying) return;
    final asset = _maintenanceCandidate;
    if (asset == null) return;

    final assetId = _intValue(asset['asset_id']);
    if (assetId <= 0) {
      setState(() {
        _message =
            'Unable to start maintenance because the asset id is missing.';
        _messageDanger = true;
        _scanResult = _ScanResult.danger(
          title: 'Missing Asset ID',
          message: _message,
        );
      });
      return;
    }

    setState(() {
      _verifying = true;
      _scanResult = null;
    });
    try {
      final created = await _api.createTechnicianMaintenance(
        assetId: assetId,
        maintenanceType: maintenanceType,
      );
      final verified = await _api.verifyMaintenanceAssetScan(
        qrCode: _qrController.text.trim(),
      );
      if (!mounted) return;
      setState(() {
        _match = verified['matched'] == true ? verified : null;
        _maintenanceCandidate = null;
        _assetDetails = null;
        _message =
            created['message']?.toString() ??
            '${maintenanceType == 'checkup' ? 'Checkup' : 'Repair'} started.';
        _messageDanger = false;
        _scanResult = _ScanResult.success(
          title: maintenanceType == 'checkup'
              ? 'Checkup Started'
              : 'Repair Started',
          message: _message,
        );
      });
      _scrollToResult();
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _message = (error is ApiException
            ? error.message
            : 'Unable to connect. Please retry.');
        _messageDanger = true;
        _scanResult = _ScanResult.danger(
          title: 'Unable to Start',
          message: (error is ApiException
              ? error.message
              : 'Unable to connect. Please retry.'),
        );
      });
    } finally {
      if (mounted) {
        setState(() => _verifying = false);
      }
    }
  }

  Future<void> _resolveMatchedWork() async {
    if (_verifying) return;
    final log = _match?['maintenance_log'];
    if (log is! Map) return;

    final updated = await Navigator.of(context).push<Map<String, dynamic>>(
      MaterialPageRoute(
        builder: (_) => ResolveMaintenanceScreen(
          log: Map<String, dynamic>.from(log),
          api: _api,
        ),
      ),
    );

    if (updated == null || !mounted) return;
    setState(() {
      _message =
          'Maintenance outcome saved: ${_maintenanceStatusLabel(_maintenanceStatus(updated))}.';
      _messageDanger = false;
      _scanResult = _ScanResult.success(
        title: 'Outcome saved',
        message: _message,
      );
      _match = {
        ...?_match,
        'maintenance_log': updated,
        'can_start': false,
        'can_resolve': false,
      };
    });
  }

  @override
  Widget build(BuildContext context) {
    final log = _match?['maintenance_log'];
    final asset = _match?['asset'];
    final showingDetails = _scanMode == 'details';

    return _InventoryPage(
      child: Scaffold(
        backgroundColor: const Color(0xFFF8FAFC),
        appBar: AppBar(
          title: const Text('Technician Scanner'),
          backgroundColor: const Color(0xFF3B1F82),
          foregroundColor: Colors.white,
        ),
        bottomNavigationBar: widget.expectedLog == null
            ? _technicianNavigation(1, _handleTechnicianNavigation)
            : null,
        body: ListView(
          controller: _scrollController,
          padding: const EdgeInsets.all(18),
          children: [
            if (widget.expectedLog != null)
              _InspectionPanel(
                children: [
                  const _InspectionHeading('Verify this job?s asset'),
                  Text(
                    _inspectionText(
                      widget.expectedLog!['asset_name'],
                      'Maintenance asset',
                    ),
                  ),
                  Text(_inspectionText(widget.expectedLog!['property_number'])),
                  const SizedBox(height: 8),
                  const Text(
                    'Scan the expected asset before updating this job.',
                  ),
                ],
              )
            else
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final mode in ['details', 'maintenance'])
                    ChoiceChip(
                      label: Text(
                        mode == 'details'
                            ? 'Asset details'
                            : 'Maintenance work',
                      ),
                      selected: _scanMode == mode,
                      onSelected: _verifying
                          ? null
                          : (_) => setState(() {
                              _scanMode = mode;
                              _match = null;
                              _assetDetails = null;
                              _maintenanceCandidate = null;
                              _message = '';
                              _scanResult = null;
                            }),
                    ),
                ],
              ),
            const SizedBox(height: 16),
            if (!_scannerOpen)
              _ScannerClosedCard(
                onOpen: _openScanner,
                title: 'Scan an asset QR code',
                subtitle: showingDetails
                    ? 'View asset details.'
                    : 'Verify the asset, then choose a maintenance action.',
                buttonLabel: 'Open camera',
              ),
            const SizedBox(height: 16),
            if (_scannerOpen) ...[
              ClipRRect(
                borderRadius: BorderRadius.circular(16),
                child: AspectRatio(
                  aspectRatio: 1,
                  child: Stack(
                    children: [
                      MobileScanner(
                        controller: _scannerController,
                        onDetect: (capture) {
                          String? value;
                          for (final barcode in capture.barcodes) {
                            final candidate = barcode.rawValue?.trim() ?? '';
                            if (candidate.isNotEmpty) {
                              value = candidate;
                              break;
                            }
                          }
                          if (value != null && !_verifying) {
                            _verify(value);
                          }
                        },
                      ),
                      Center(
                        child: Container(
                          width: 190,
                          height: 190,
                          decoration: BoxDecoration(
                            border: Border.all(color: Colors.white, width: 3),
                            borderRadius: BorderRadius.circular(18),
                          ),
                          alignment: Alignment.center,
                          child: const Text(
                            'Align QR here',
                            style: TextStyle(
                              color: Colors.white,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ),
                      ),
                      Positioned(
                        left: 18,
                        right: 18,
                        bottom: 18,
                        child: Container(
                          decoration: BoxDecoration(
                            color: Colors.black.withAlpha(150),
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Row(
                            mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                            children: [
                              IconButton(
                                onPressed: _scannerController.toggleTorch,
                                icon: const Icon(Icons.flash_on),
                                color: Colors.white,
                                tooltip: 'Torch',
                              ),
                              IconButton(
                                onPressed: _scannerController.switchCamera,
                                icon: const Icon(Icons.cameraswitch),
                                color: Colors.white,
                                tooltip: 'Switch Camera',
                              ),
                              IconButton(
                                onPressed: _toggleScannerPause,
                                icon: Icon(
                                  _scannerPaused
                                      ? Icons.play_arrow
                                      : Icons.pause,
                                ),
                                color: Colors.white,
                                tooltip: _scannerPaused ? 'Resume' : 'Pause',
                              ),
                              IconButton(
                                onPressed: _closeScanner,
                                icon: const Icon(Icons.close),
                                color: Colors.white,
                                tooltip: 'Close',
                              ),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 16),
            ],
            TextField(
              controller: _qrController,
              enabled: !_verifying,
              onChanged: (_) => setState(() {
                _match = null;
                _assetDetails = null;
                _maintenanceCandidate = null;
                _scanResult = null;
                _message = '';
              }),
              textInputAction: TextInputAction.search,
              onSubmitted: (_) => _verify(),
              decoration: InputDecoration(
                labelText: 'QR Code / Property Number',
                prefixIcon: const Icon(Icons.qr_code_2),
                suffixIcon: IconButton(
                  onPressed: _verifying ? null : () => _verify(),
                  icon: _verifying
                      ? const SizedBox(
                          width: 18,
                          height: 18,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.search),
                ),
              ),
            ),
            SizedBox(key: _resultKey),
            if (_scanResult != null) ...[
              const SizedBox(height: 14),
              _ScanResultCard(result: _scanResult!),
            ] else if (_message.isNotEmpty) ...[
              const SizedBox(height: 14),
              _MessageBox(message: _message, danger: _messageDanger),
            ],
            if (_assetDetails != null) ...[
              const SizedBox(height: 16),
              _TechnicianAssetDetailsCard(asset: _assetDetails!),
            ],
            if (_maintenanceCandidate != null) ...[
              const SizedBox(height: 16),
              _TechnicianAssetDetailsCard(asset: _maintenanceCandidate!),
              const SizedBox(height: 12),
              Card(
                elevation: 0,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(16),
                  side: const BorderSide(color: Color(0xFFE2E8F0)),
                ),
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'Start Maintenance',
                        style: TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w800,
                          color: Color(0xFF1E293B),
                        ),
                      ),
                      const SizedBox(height: 6),
                      const Text(
                        'Choose the work type. This will assign the maintenance record to you.',
                        style: TextStyle(color: Color(0xFF64748B)),
                      ),
                      const SizedBox(height: 14),
                      Row(
                        children: [
                          Expanded(
                            child: FilledButton.icon(
                              onPressed: _verifying
                                  ? null
                                  : () => _createMaintenanceFromScan('repair'),
                              icon: const Icon(Icons.build_circle_outlined),
                              label: const Text('Start repair'),
                            ),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: OutlinedButton.icon(
                              onPressed: _verifying
                                  ? null
                                  : () => _createMaintenanceFromScan('checkup'),
                              icon: const Icon(Icons.fact_check_outlined),
                              label: const Text('Start checkup'),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            ],
            if (log is Map) ...[
              const SizedBox(height: 16),
              _MaintenanceLogCard(log: Map<String, dynamic>.from(log)),
              if (asset is Map) ...[
                const SizedBox(height: 12),
                _MessageBox(
                  message:
                      'Matched asset: ${asset['property_number'] ?? asset['qr_code_string'] ?? '-'}',
                ),
              ],
              const SizedBox(height: 12),
              if (_match?['can_start'] == true)
                FilledButton.icon(
                  onPressed: _verifying ? null : _startMatchedWork,
                  icon: const Icon(Icons.play_arrow),
                  label: const Text('Start work'),
                ),
              if (_match?['can_resolve'] == true)
                FilledButton.icon(
                  onPressed: _verifying ? null : _resolveMatchedWork,
                  icon: const Icon(Icons.check_circle),
                  label: const Text('Continue work'),
                ),
            ],
          ],
        ),
      ),
    );
  }
}

class _TechnicianAssetDetailsCard extends StatelessWidget {
  const _TechnicianAssetDetailsCard({required this.asset});

  final Map<String, dynamic> asset;

  @override
  Widget build(BuildContext context) {
    final title =
        asset['asset_name']?.toString() ??
        asset['article_name']?.toString() ??
        asset['description']?.toString() ??
        'Asset Details';
    final propertyNumber = asset['property_number']?.toString() ?? '-';
    final imageUrl = asset['asset_image_url']?.toString() ?? '';

    return Card(
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: Color(0xFFE2E8F0)),
      ),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(14),
              child: AspectRatio(
                aspectRatio: 16 / 9,
                child: imageUrl.isNotEmpty
                    ? Image.network(
                        imageUrl,
                        fit: BoxFit.cover,
                        errorBuilder: (_, _, _) => const _AssetImageFallback(
                          label: 'Image unavailable',
                        ),
                      )
                    : const _AssetImageFallback(label: 'No asset image'),
              ),
            ),
            const SizedBox(height: 14),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const CircleAvatar(
                  backgroundColor: Color(0xFFEDE9FE),
                  foregroundColor: Color(0xFF3B1F82),
                  child: Icon(Icons.inventory_2_outlined),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        title,
                        style: const TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.w800,
                          color: Color(0xFF1E293B),
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        propertyNumber,
                        style: const TextStyle(
                          color: Color(0xFF475569),
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 14),
            _TechnicianFact(
              label: 'QR Code',
              value: asset['qr_code_string']?.toString() ?? '-',
            ),
            _TechnicianFact(
              label: 'Serial No.',
              value: asset['serial_number']?.toString() ?? '-',
            ),
            _TechnicianFact(
              label: 'Condition',
              value: asset['condition_label']?.toString() ?? '-',
            ),
            _TechnicianFact(
              label: 'Category',
              value:
                  asset['category_name']?.toString() ??
                  asset['classification_name']?.toString() ??
                  '-',
            ),
            _TechnicianFact(
              label: 'Office',
              value: asset['office_name']?.toString() ?? '-',
            ),
            _TechnicianFact(
              label: 'Location',
              value: asset['location_name']?.toString() ?? '-',
            ),
            _TechnicianFact(
              label: 'Current Holder',
              value: asset['current_holder_name']?.toString() ?? '-',
            ),
            _TechnicianFact(
              label: 'Reference',
              value: asset['current_reference_number']?.toString() ?? '-',
            ),
            _TechnicianFact(
              label: 'Required Tech',
              value: asset['required_technician_label']?.toString() ?? '-',
            ),
          ],
        ),
      ),
    );
  }
}

class _AssetImageFallback extends StatelessWidget {
  const _AssetImageFallback({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      color: const Color(0xFFEDE9FE),
      alignment: Alignment.center,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(Icons.image_outlined, color: Color(0xFF3B1F82), size: 42),
          const SizedBox(height: 8),
          Text(
            label,
            style: const TextStyle(
              color: Color(0xFF3B1F82),
              fontWeight: FontWeight.w800,
            ),
          ),
        ],
      ),
    );
  }
}

class AssetScannerScreen extends StatefulWidget {
  const AssetScannerScreen({
    super.key,
    this.api,
    required this.session,
    this.selectedNavIndex = -1,
    this.helperToken,
    this.helperName,
  });

  final Map<String, dynamic> session;
  final ApiService? api;
  final int selectedNavIndex;
  final String? helperToken;
  final String? helperName;

  @override
  State<AssetScannerScreen> createState() => _AssetScannerScreenState();
}

class _AssetScannerScreenState extends State<AssetScannerScreen> {
  late final ApiService _api = widget.api ?? ApiService();
  final MobileScannerController _scannerController = MobileScannerController();
  final TextEditingController _qrController = TextEditingController();
  final TextEditingController _locationController = TextEditingController();
  final TextEditingController _remarksController = TextEditingController();

  Map<String, dynamic>? _preview;
  Map<String, dynamic>? _lastSavedScan;
  _ScanResult? _scanResult;
  bool _scannerOpen = false;
  bool _scannerPaused = false;
  bool _cameraBusy = false;
  bool _previewing = false;
  bool _saving = false;
  bool _syncingQueue = false;
  int _pendingQueueCount = 0;
  String? _lookupError;
  String? _locationChoice;
  String? _locationError;
  String _conditionId = '2';
  String _message = '';
  bool _messageDanger = false;

  static const List<Map<String, String>> _conditionOptions = [
    {'value': '1', 'label': 'New'},
    {'value': '2', 'label': 'Good'},
    {'value': '3', 'label': 'Fair'},
    {'value': '4', 'label': 'Poor'},
    {'value': '5', 'label': 'Unserviceable'},
  ];

  int get _sessionId => _intValue(widget.session['inventory_count_session_id']);
  bool get _isHelper => (widget.helperToken ?? '').isNotEmpty;
  bool get _scanAllowed => _sessionCanScan(widget.session);

  @override
  void initState() {
    super.initState();
    if (_isHelper) _locationController.text = widget.session['helper_office_name']?.toString() ?? '';
    _refreshPendingQueue();
    _syncQueuedScans(silent: true);
  }

  @override
  void dispose() {
    _scannerController.dispose();
    _qrController.dispose();
    _locationController.dispose();
    _remarksController.dispose();
    super.dispose();
  }

  Future<void> _refreshPendingQueue() async {
    final count = await OfflineScanQueue.count();
    if (!mounted) return;
    setState(() => _pendingQueueCount = count);
  }

  void _handleClerkNavigation(int index) {
    switch (index) {
      case 0:
        Navigator.of(context).pop();
        break;
      case _clerkScanTab:
        break;
      case _clerkHistoryTab:
        Navigator.of(context).pushReplacement(
          MaterialPageRoute(
            builder: (_) =>
                RecentScansScreen(session: widget.session, selectedNavIndex: _clerkHistoryTab, api: widget.api),
          ),
        );
        break;
    }
  }

  Future<void> _syncQueuedScans({bool silent = false}) async {
    if (_syncingQueue) return;

    setState(() {
      _syncingQueue = true;
      if (!silent) {
        _message = '';
        _messageDanger = false;
        _scanResult = null;
      }
    });

    final queue = await OfflineScanQueue.load();
    final remaining = <Map<String, dynamic>>[];
    var synced = 0;

    for (final item in queue) {
      if (item['sync_status'] == 'failed_validation') {
        remaining.add(item);
        continue;
      }
      try {
        await _api.saveScan(
          sessionId: _intValue(item['session_id']),
          qrCode: item['qr_code']?.toString() ?? '',
          conditionRateId: _intValue(item['condition_rate_id']),
          scannedLocation: item['scanned_location']?.toString() ?? '',
          remarks: item['remarks']?.toString() ?? '',
          helperToken: item['helper_token']?.toString(),
          foundInAssignedScope: item['found_in_assigned_scope'] == true,
        );
        synced += 1;
      } on ApiException catch (error) {
        remaining.add({...item, 'sync_status': error.isPermanentScanFailure ? 'failed_validation' : 'pending', 'sync_error': error.message});
      } catch (_) {
        remaining.add(item);
      }
    }

    await OfflineScanQueue.save(remaining);

    if (!mounted) return;
    setState(() {
      _pendingQueueCount = remaining.length;
      _syncingQueue = false;
      if (!silent && synced > 0) {
        _message = '$synced queued scan${synced == 1 ? '' : 's'} synced.';
        _messageDanger = false;
        _scanResult = _ScanResult.success(
          title: 'Queued Scans Synced',
          message: _message,
        );
      } else if (!silent && remaining.isNotEmpty) {
        _message =
            '${remaining.length} scan${remaining.length == 1 ? '' : 's'} not saved to the server. ${remaining.where((item) => item['sync_status'] == 'failed_validation').length} require review. ${remaining.first['sync_error'] ?? 'Check your connection and sign-in.'}';
        _messageDanger = true;
        _scanResult = _ScanResult.warning(
          title: 'Scans Not Yet Saved',
          message: _message,
        );
      }
    });
  }

  Future<void> _previewAsset([String? rawValue]) async {
    if (!_scanAllowed || _previewing || _saving) return;
    final qrValue = (rawValue ?? _qrController.text).trim();
    if (qrValue.isEmpty) {
      if (_isHelper) {
        setState(() => _lookupError = 'Enter a property number or scan a QR code.');
        return;
      }
      setState(() {
        _message = 'Scan a QR code or enter a property number.';
        _messageDanger = true;
        _scanResult = _ScanResult.danger(
          title: 'Nothing to Scan',
          message: _message,
        );
      });
      return;
    }

    _qrController.text = qrValue;
    FocusScope.of(context).unfocus();
    setState(() {
      _lookupError = null;
      _preview = null;
      _lastSavedScan = null;
      _previewing = true;
      _locationChoice = null;
      _locationError = null;
      if (!_isHelper) _locationController.clear();
      _message = '';
      _messageDanger = false;
      _scanResult = null;
    });

    try {
      final response = await _api.previewAsset(
        _sessionId,
        qrValue,
        helperToken: widget.helperToken,
      );

      if (!mounted) return;
      setState(() {
        _preview = response;
        _lastSavedScan = null;
        _scannerOpen = false;
        _message = response['status_label']?.toString() ?? 'Ready to scan';
        _messageDanger = false;
        final duplicate = _intValue(response['is_duplicate']) == 1;
        final found = response['asset_found'] == true;
        _scanResult = duplicate
            ? _ScanResult.warning(
                title: 'Already Scanned',
                message: 'This asset was already counted in this session.',
                detail:
                    'Scanned by ${response['duplicate_scanned_by'] ?? 'another user'} at ${response['duplicate_scanned_at'] ?? '-'}.',
              )
            : found
            ? _ScanResult.success(
                title: 'Asset Found',
                message: 'Review the details, then confirm the scan.',
              )
            : _ScanResult.danger(
                title: 'Asset Not Found',
                message:
                    response['message']?.toString() ??
                    'This code does not match an asset in the session.',
              );
      });
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() {
        _preview = null;
        _message = error.message;
        _messageDanger = true;
        _scanResult = _ScanResult.danger(
          title: error.statusCode == 404 ? 'Asset Not Found' : 'Preview Failed',
          message: error.message,
        );
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _preview = null;
        _scanResult = _ScanResult.danger(
          title: 'Cannot find asset',
          message: 'Cannot reach the server. Check your connection and try again.',
        );
      });
    } finally {
      if (mounted) {
        setState(() => _previewing = false);
      }
    }
  }

  Future<void> _saveScan() async {
    if (!_scanAllowed || _saving) return;
    final qrValue = _qrController.text.trim();
    if (_preview == null || qrValue.isEmpty) {
      setState(() {
        _message = 'Preview the asset before confirming the scan.';
        _messageDanger = true;
        _scanResult = _ScanResult.warning(
          title: 'Preview Required',
          message: _message,
        );
      });
      return;
    }

    if (!_isHelper && (_locationChoice == null || _locationController.text.trim().isEmpty)) {
      setState(() => _locationError = _locationChoice == 'other'
          ? 'Enter the location where you found this asset.'
          : 'Select where you found this asset.');
      return;
    }

    final requiresScopeConfirmation = _preview?['requires_scope_confirmation'] == true;
    if (requiresScopeConfirmation) {
      final confirmed = await showDialog<bool>(context: context, builder: (context) => AlertDialog(
        title: const Text('Asset recorded in another office'),
        content: Text('Was this asset physically found in your assigned office: ${_preview?['helper_office_name']}? Confirm only if you are inspecting it there. This will be recorded as a location discrepancy.'),
        actions: [TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Cancel')), FilledButton(onPressed: () => Navigator.pop(context, true), child: const Text('Found in assigned office'))],
      ));
      if (confirmed != true) return;
    }
    if (!mounted) return;
    final isDuplicate = _intValue(_preview!['is_duplicate']) == 1;
    if (isDuplicate) {
      final proceed = await showDialog<bool>(
        context: context,
        builder: (context) => AlertDialog(
          title: const Text('Duplicate Scan'),
          content: const Text(
            'This asset was already scanned in this session. Save another scan record?',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(context).pop(false),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: () => Navigator.of(context).pop(true),
              child: const Text('Save Anyway'),
            ),
          ],
        ),
      );

      if (proceed != true) return;
    }

    setState(() {
      _saving = true;
      _message = '';
      _messageDanger = false;
      _scanResult = null;
    });

    final offlinePayload = {
      'session_id': _sessionId,
      'found_in_assigned_scope': requiresScopeConfirmation,
      'qr_code': qrValue,
      'condition_rate_id': _intValue(_conditionId),
      'scanned_location': _locationController.text.trim(),
      'remarks': _remarksController.text.trim(),
      'queued_at': DateTime.now().toIso8601String(),
      'asset_name': _preview?['asset_name']?.toString() ?? qrValue,
      'property_number': _preview?['property_number']?.toString() ?? qrValue,
      if (_isHelper) 'helper_token': widget.helperToken,
      if (_isHelper) 'scanned_by_name': widget.helperName,
    };

    try {
      final response = await _api.saveScan(
        sessionId: _sessionId,
        qrCode: qrValue,
        conditionRateId: _intValue(_conditionId),
        scannedLocation: _locationController.text.trim(),
        remarks: _remarksController.text.trim(),
        helperToken: widget.helperToken,
        foundInAssignedScope: requiresScopeConfirmation,
      );

      if (!mounted) return;
      setState(() {
        _lastSavedScan = response;
        _preview = null;
        _qrController.clear();
        _locationController.text = _isHelper ? widget.session['helper_office_name']?.toString() ?? '' : '';
        _locationChoice = null;
        _locationError = null;
        _remarksController.clear();
        _conditionId = '2';
        _message = response['message']?.toString() ?? 'Scan saved.';
        _messageDanger = false;
        _scanResult = _ScanResult.success(
          title: 'Scan Saved',
          message: _message,
          detail: response['scan_status_label']?.toString(),
        );
      });
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() {
        _message = error.message;
        _messageDanger = true;
        _scanResult = _ScanResult.danger(
          title: 'Scan Not Saved',
          message: error.message,
        );
      });
    } catch (_) {
      await OfflineScanQueue.enqueue(offlinePayload);
      await _refreshPendingQueue();

      if (!mounted) return;
      setState(() {
        _lastSavedScan = {
          ...offlinePayload,
          'scan_status_label': 'Pending sync',
        };
        _preview = null;
        _qrController.clear();
        _locationController.text = _isHelper ? widget.session['helper_office_name']?.toString() ?? '' : '';
        _remarksController.clear();
        _conditionId = '2';
        _message = 'No connection. Scan saved offline and will sync later.';
        _messageDanger = false;
        _scanResult = _ScanResult.warning(
          title: 'Saved Offline',
          message: _message,
          detail: 'It will sync automatically when the API is reachable.',
        );
      });
    } finally {
      if (mounted) {
        setState(() => _saving = false);
      }
    }
  }

  Widget _buildScannedLocation() {
    final expected = _preview?['expected_location']?.toString().trim() ?? '';
    final hasExpected = expected.isNotEmpty && expected != '-';
    final locations = (_preview?['location_options'] as List? ?? [])
        .map((value) => value.toString().trim())
        .where((value) => value.isNotEmpty && value.toLowerCase() != expected.toLowerCase())
        .toSet().toList();
    final actual = _locationController.text.trim();
    final differs = hasExpected && actual.isNotEmpty && actual.toLowerCase() != expected.toLowerCase();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        DropdownButtonFormField<String>(
          key: const ValueKey('scanned-location-choice'),
          initialValue: _locationChoice,
          isExpanded: true,
          decoration: InputDecoration(
            labelText: 'Scanned Location',
            hintText: 'Select where you found the asset',
            prefixIcon: const Icon(Icons.location_on_outlined),
            errorText: _locationChoice == 'other' ? null : _locationError,
            errorMaxLines: 2,
          ),
          items: [
            if (hasExpected) DropdownMenuItem(value: 'expected', child: Text('Same as expected — $expected', overflow: TextOverflow.ellipsis)),
            ...locations.map((name) => DropdownMenuItem(value: 'registered:$name', child: Text(name, overflow: TextOverflow.ellipsis))),
            const DropdownMenuItem(value: 'other', child: Text('Other / Unlisted location', overflow: TextOverflow.ellipsis)),
          ],
          onChanged: _saving ? null : (value) => setState(() {
            _locationChoice = value;
            _locationError = null;
            _locationController.text = value == 'expected' ? expected
                : value != null && value.startsWith('registered:') ? value.substring('registered:'.length) : '';
          }),
        ),
        if (_locationChoice == 'other') ...[
          const SizedBox(height: 12),
          TextField(
            key: const ValueKey('other-scanned-location'),
            controller: _locationController,
            enabled: !_saving,
            maxLength: 255,
            decoration: InputDecoration(
              labelText: 'Actual location found',
              hintText: 'Enter the building, office, or room',
              errorText: _locationError,
              errorMaxLines: 2,
            ),
            onChanged: (_) => setState(() => _locationError = null),
          ),
        ],
        if (differs) ...[
          const SizedBox(height: 8),
          const Text('This will be recorded as a location discrepancy for review.', style: TextStyle(color: Color(0xFF92400E))),
        ],
      ],
    );
  }

  void _handleDetection(BarcodeCapture capture) {
    if (_previewing || _saving || _scannerPaused) return;

    final value = capture.barcodes
        .map((barcode) => barcode.rawValue?.trim() ?? '')
        .firstWhere((value) => value.isNotEmpty, orElse: () => '');

    if (value.isEmpty || value == _qrController.text.trim()) return;

    _previewAsset(value);
  }

  Future<void> _toggleScannerPause() async {
    if (_cameraBusy) return;

    setState(() => _cameraBusy = true);

    try {
      if (_scannerPaused) {
        await _scannerController.start();
      } else {
        await _scannerController.stop();
      }

      if (!mounted) return;
      setState(() => _scannerPaused = !_scannerPaused);
    } finally {
      if (mounted) {
        setState(() => _cameraBusy = false);
      }
    }
  }

  void _openScanner() {
    if (!_scanAllowed || _previewing || _saving) return;
    FocusScope.of(context).unfocus();
    setState(() {
      _preview = null;
      _lastSavedScan = null;
      _qrController.clear();
      _remarksController.clear();
      _conditionId = '2';
      _lookupError = null;
      _message = '';
      _messageDanger = false;
      _scannerOpen = true;
      _scannerPaused = false;
      _scanResult = null;
    });
  }

  Future<void> _closeScanner() async {
    if (_cameraBusy) return;

    setState(() => _cameraBusy = true);

    try {
      await _scannerController.stop();
      if (!mounted) return;
      setState(() {
        _scannerOpen = false;
        _scannerPaused = false;
      });
    } finally {
      if (mounted) {
        setState(() => _cameraBusy = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return _InventoryPage(
      child: Scaffold(
        backgroundColor: const Color(0xFFF8FAFC),
        appBar: AppBar(
          title: Text(_isHelper ? 'Helper scan' : 'Scan asset'),
          automaticallyImplyLeading: widget.selectedNavIndex < 0,
          backgroundColor: const Color(0xFF3B1F82),
          foregroundColor: Colors.white,
        ),
        bottomNavigationBar: widget.selectedNavIndex >= 0
            ? _clerkNavigationBar(
                selectedIndex: widget.selectedNavIndex,
                onDestinationSelected: _handleClerkNavigation,
              )
            : null,
        body: ListView(
          padding: const EdgeInsets.all(18),
          children: [
            if (_isHelper)
              _HelperScanSummary(
                session: widget.session,
                helperName: widget.helperName,
              )
            else
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: _SessionSummary(session: widget.session),
                ),
              ),
            const SizedBox(height: 16),
            if (!_scanAllowed) ...[
              _MessageBox(message: _sessionScanHint(widget.session)),
              const SizedBox(height: 16),
            ],
            if (_pendingQueueCount > 0) ...[
              _OfflineQueueCard(
                pendingCount: _pendingQueueCount,
                syncing: _syncingQueue,
                onSync: () => _syncQueuedScans(),
              ),
              const SizedBox(height: 14),
            ],
            if (_lastSavedScan != null) ...[
              _ScanSavedCard(
                scan: _lastSavedScan!,
                onScanNext: _openScanner,
                onViewRecent: () {
                  Navigator.of(context).pushReplacement(
                    MaterialPageRoute(
                      builder: (_) => RecentScansScreen(
                        session: widget.session,
                        selectedNavIndex: _isHelper ? -1 : _clerkHistoryTab,
                        api: widget.api,
                        helperToken: widget.helperToken,
                        helperName: widget.helperName,
                      ),
                    ),
                  );
                },
              ),
              const SizedBox(height: 14),
            ],
            if (_scannerOpen)
              ClipRRect(
                borderRadius: BorderRadius.circular(18),
                child: SizedBox(
                  height: 280,
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      MobileScanner(
                        controller: _scannerController,
                        onDetect: _handleDetection,
                      ),
                      const _ScanFrameOverlay(),
                      Positioned(
                        left: 12,
                        right: 12,
                        bottom: 12,
                        child: _ScannerControlBar(
                          paused: _scannerPaused,
                          onToggleTorch: () {
                            _scannerController.toggleTorch();
                          },
                          onSwitchCamera: () {
                            _scannerController.switchCamera();
                          },
                          onTogglePause: () {
                            _toggleScannerPause();
                          },
                          onClose: () {
                            _closeScanner();
                          },
                        ),
                      ),
                    ],
                  ),
                ),
              )
            else if (_scanAllowed &&
                _isHelper &&
                _preview == null &&
                _lastSavedScan == null)
              _HelperScanAction(onOpen: _previewing ? null : _openScanner)
            else if (_scanAllowed && !_isHelper)
              _ScannerClosedCard(
                onOpen: () {
                  _openScanner();
                },
              ),
            const SizedBox(height: 16),
            Text(
              _isHelper
                  ? 'Or find an asset manually'
                  : 'Or enter a property number',
              textAlign: TextAlign.center,
              style: const TextStyle(color: _appMutedText),
            ),
            const SizedBox(height: 12),
            TextField(
              enabled: _scanAllowed && !_saving && !_previewing,
              controller: _qrController,
              textInputAction: TextInputAction.done,
              onSubmitted: (_) {
                if (!_previewing) {
                  _previewAsset();
                }
              },
              onChanged: (_) => setState(() {
                      _lookupError = null;
                      _preview = null;
                      _lastSavedScan = null;
                      _scanResult = null;
                      _message = '';
                      _locationChoice = null;
                      _locationError = null;
                      if (!_isHelper) _locationController.clear();
                    }),
              decoration: InputDecoration(
                labelText: _isHelper
                    ? 'Property number'
                    : 'Property number or QR code',
                floatingLabelBehavior: _isHelper
                    ? FloatingLabelBehavior.always
                    : FloatingLabelBehavior.auto,
                hintText: _isHelper ? 'e.g. 2026-001' : null,
                errorText: _lookupError,
                errorMaxLines: 2,
                prefixIcon: const Icon(Icons.qr_code),
              ),
            ),
            const SizedBox(height: 10),
            OutlinedButton.icon(
              onPressed: _scanAllowed && !_previewing && !_saving
                  ? () => _previewAsset()
                  : null,
              icon: const Icon(Icons.search),
              label: Text(_previewing ? 'Finding asset...' : 'Find asset'),
            ),
            if (_scanResult != null) ...[
              const SizedBox(height: 12),
              _ScanResultCard(result: _scanResult!),
            ] else if (_message.isNotEmpty) ...[
              const SizedBox(height: 12),
              _MessageBox(message: _message, danger: _messageDanger),
            ],
            if (_preview != null) ...[
              const SizedBox(height: 14),
              _AssetPreviewCard(preview: _preview!),
              if (_isHelper)
                TextButton.icon(
                  onPressed: _saving ? null : _openScanner,
                  icon: const Icon(Icons.qr_code_scanner),
                  label: const Text('Scan another asset'),
                ),
              const SizedBox(height: 14),
              DropdownButtonFormField<String>(
                value: _conditionId,
                decoration: const InputDecoration(
                  labelText: 'Observed Condition',
                  prefixIcon: Icon(Icons.health_and_safety_outlined),
                ),
                items: _conditionOptions
                    .map(
                      (option) => DropdownMenuItem(
                        value: option['value'],
                        child: Text(option['label'] ?? ''),
                      ),
                    )
                    .toList(),
                onChanged: _saving
                    ? null
                    : (value) => setState(() => _conditionId = value ?? '2'),
              ),
              const SizedBox(height: 12),
              if (_isHelper)
                TextField(
                  controller: _locationController,
                  readOnly: true,
                  decoration: const InputDecoration(
                    labelText: 'Scanned Location',
                    prefixIcon: Icon(Icons.location_on_outlined),
                  ),
                )
              else
                _buildScannedLocation(),
              const SizedBox(height: 12),
              TextField(
                controller: _remarksController,
                minLines: 3,
                maxLines: 4,
                decoration: const InputDecoration(
                  labelText: 'Remarks',
                  alignLabelWithHint: true,
                  prefixIcon: Icon(Icons.notes_outlined),
                ),
              ),
              const SizedBox(height: 18),
              FilledButton.icon(
                onPressed: _saving || !_scanAllowed ? null : _saveScan,
                icon: _saving
                    ? const SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: Colors.white,
                        ),
                      )
                    : const Icon(Icons.check_circle),
                label: Text(_saving ? 'Saving...' : 'Confirm Scan'),
                style: FilledButton.styleFrom(
                  padding: const EdgeInsets.symmetric(vertical: 14),
                ),
              ),
            ],
            if (_isHelper) ...[
              const SizedBox(height: 12),
              TextButton.icon(
                onPressed: _saving || _previewing || _scannerOpen
                    ? null
                    : () {
                        Navigator.of(context).push(
                          MaterialPageRoute(
                            builder: (_) => RecentScansScreen(
                              session: widget.session,
                              api: widget.api,
                              helperToken: widget.helperToken,
                              helperName: widget.helperName,
                            ),
                          ),
                        );
                      },
                icon: const Icon(Icons.history),
                label: const Text('Recent scans'),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _ScannerClosedCard extends StatelessWidget {
  const _ScannerClosedCard({
    required this.onOpen,
    this.title = 'Scan an asset QR code',
    this.subtitle = 'Position the code inside the camera frame.',
    this.buttonLabel = 'Open camera',
  });

  final VoidCallback onOpen;
  final String title;
  final String subtitle;
  final String buttonLabel;

  @override
  Widget build(BuildContext context) => Card(
    color: _appTint,
    child: Padding(
      padding: const EdgeInsets.all(20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Icon(Icons.qr_code_scanner, size: 40, color: _appPrimary),
          const SizedBox(height: 12),
          Text(
            title,
            textAlign: TextAlign.center,
            style: const TextStyle(
              color: _appText,
              fontSize: 20,
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            subtitle,
            textAlign: TextAlign.center,
            style: const TextStyle(color: _appMutedText),
          ),
          const SizedBox(height: 20),
          FilledButton.icon(
            onPressed: onOpen,
            icon: const Icon(Icons.photo_camera_outlined),
            label: Text(buttonLabel),
          ),
        ],
      ),
    ),
  );
}

class _ScanFrameOverlay extends StatelessWidget {
  const _ScanFrameOverlay();

  @override
  Widget build(BuildContext context) {
    return Container(
      color: Colors.black.withOpacity(0.18),
      child: Center(
        child: Container(
          width: 190,
          height: 190,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: Colors.white, width: 3),
          ),
          child: const Center(
            child: Text(
              'Align QR here',
              style: TextStyle(
                color: Colors.white,
                fontWeight: FontWeight.w800,
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _ScannerControlBar extends StatelessWidget {
  const _ScannerControlBar({
    required this.paused,
    required this.onToggleTorch,
    required this.onSwitchCamera,
    required this.onTogglePause,
    required this.onClose,
  });

  final bool paused;
  final VoidCallback onToggleTorch;
  final VoidCallback onSwitchCamera;
  final VoidCallback onTogglePause;
  final VoidCallback onClose;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
      decoration: BoxDecoration(
        color: Colors.black.withOpacity(0.58),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceEvenly,
        children: [
          _ScannerIconButton(
            icon: Icons.flash_on,
            label: 'Torch',
            onTap: onToggleTorch,
          ),
          _ScannerIconButton(
            icon: Icons.cameraswitch,
            label: 'Flip',
            onTap: onSwitchCamera,
          ),
          _ScannerIconButton(
            icon: paused ? Icons.play_arrow : Icons.pause,
            label: paused ? 'Resume' : 'Pause',
            onTap: onTogglePause,
          ),
          _ScannerIconButton(icon: Icons.close, label: 'Close', onTap: onClose),
        ],
      ),
    );
  }
}

class _ScannerIconButton extends StatelessWidget {
  const _ScannerIconButton({
    required this.icon,
    required this.label,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message: label,
      child: IconButton(
        onPressed: onTap,
        icon: Icon(icon, color: Colors.white),
      ),
    );
  }
}

class _OfflineQueueCard extends StatelessWidget {
  const _OfflineQueueCard({
    required this.pendingCount,
    required this.syncing,
    required this.onSync,
  });

  final int pendingCount;
  final bool syncing;
  final VoidCallback onSync;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: const Color(0xFFFFFBEB),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: const Color(0xFFFDE68A)),
      ),
      child: Row(
        children: [
          const Icon(Icons.cloud_off, color: Color(0xFF92400E)),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              '$pendingCount scan${pendingCount == 1 ? '' : 's'} pending sync',
              style: const TextStyle(
                color: Color(0xFF92400E),
                fontWeight: FontWeight.w800,
              ),
            ),
          ),
          TextButton.icon(
            onPressed: syncing ? null : onSync,
            icon: syncing
                ? const SizedBox(
                    width: 16,
                    height: 16,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Icon(Icons.sync),
            label: Text(syncing ? 'Syncing' : 'Sync'),
          ),
        ],
      ),
    );
  }
}

class _ScanSavedCard extends StatelessWidget {
  const _ScanSavedCard({
    required this.scan,
    required this.onScanNext,
    required this.onViewRecent,
  });

  final Map<String, dynamic> scan;
  final VoidCallback onScanNext;
  final VoidCallback onViewRecent;

  @override
  Widget build(BuildContext context) {
    final pending = scan['scan_status_label'] == 'Pending sync';
    return Card(
      elevation: 0,
      color: pending ? const Color(0xFFFFFBEB) : const Color(0xFFF0FDF4),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: BorderSide(
          color: pending ? const Color(0xFFFDE68A) : const Color(0xFF86EFAC),
        ),
      ),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Wrap(
              spacing: 8,
              runSpacing: 8,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Icon(
                  pending ? Icons.cloud_upload_outlined : Icons.check_circle,
                  color: pending
                      ? const Color(0xFF92400E)
                      : const Color(0xFF16A34A),
                ),
                Text(
                  pending ? 'Saved on this device' : 'Scan saved',
                  style: const TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.w800,
                    color: _appText,
                  ),
                ),
                _StatusPill(status: pending ? 'Pending upload' : 'Synced'),
              ],
            ),
            const SizedBox(height: 12),
            Text(
              scan['asset_name']?.toString() ??
                  scan['qr_code_string']?.toString() ??
                  '-',
              style: const TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w800,
                color: Color(0xFF1E293B),
              ),
            ),
            const SizedBox(height: 6),
            Text(
              scan['property_number']?.toString() ??
                  scan['qr_code_string']?.toString() ??
                  '-',
              style: const TextStyle(color: Color(0xFF475569)),
            ),
            const SizedBox(height: 14),
            Wrap(
              spacing: 10,
              runSpacing: 10,
              children: [
                OutlinedButton(
                  onPressed: onViewRecent,
                  child: const Text('View history'),
                ),
                FilledButton(
                  onPressed: onScanNext,
                  child: const Text('Scan next'),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class RecentScansScreen extends StatefulWidget {
  const RecentScansScreen({
    super.key,
    this.api,
    required this.session,
    this.selectedNavIndex = -1,
    this.helperToken,
    this.helperName,
  });

  final Map<String, dynamic> session;
  final int selectedNavIndex;
  final String? helperToken;
  final String? helperName;

  final ApiService? api;

  @override
  State<RecentScansScreen> createState() => _RecentScansScreenState();
}

class _RecentScansScreenState extends State<RecentScansScreen> {
  late final ApiService _api = widget.api ?? ApiService();

  bool _loading = true;
  String _error = '';
  List<Map<String, dynamic>> _records = [];
  List<Map<String, dynamic>> _pendingRecords = [];

  @override
  void initState() {
    super.initState();
    _loadScans();
  }

  Future<void> _loadScans() async {
    setState(() {
      _loading = true;
      _error = '';
    });

    final sessionId = _intValue(widget.session['inventory_count_session_id']);
    try {
      final pendingQueue = await OfflineScanQueue.load();
      if (!mounted) return;
      setState(() {
        _pendingRecords = pendingQueue
            .where(
              (item) =>
                  _intValue(item['session_id']) == sessionId &&
                  ((widget.helperToken ?? '').isEmpty ||
                      item['helper_token'] == widget.helperToken),
            )
            .map(
              (item) => <String, dynamic>{
                ...item,
                'upload_state': item['sync_status'] == 'failed_validation'
                    ? 'Needs attention'
                    : 'Pending upload',
                'scanned_at': item['queued_at'],
                'qr_code_string': item['qr_code'],
                'scanned_location_name': item['scanned_location'],
              },
            )
            .toList();
      });
      final response = await _api.getInventoryCounts(
        sessionId: sessionId,
        helperToken: widget.helperToken,
      );
      final rawRecords = response['records'];
      if (!mounted) return;
      setState(() {
        _records = rawRecords is List
            ? rawRecords
                  .whereType<Map>()
                  .map(
                    (item) => <String, dynamic>{
                      ...Map<String, dynamic>.from(item),
                      'upload_state': 'Synced',
                    },
                  )
                  .toList()
            : [];
      });
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() => _error = error.message);
    } catch (_) {
      if (!mounted) return;
      setState(
        () => _error =
            'Cannot refresh server scans. Uploads saved on this device are shown below.',
      );
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  bool _openingScan = false;

  Future<void> _openScan() async {
    if (_openingScan) return;
    setState(() => _openingScan = true);
    try {
      var inventory = widget.session;
      if ((widget.helperToken ?? '').isEmpty) {
        final response = await _api.getScannerInventory();
        final assigned = _scannerInventoryFromResponse(response);
        if (assigned == null) {
          throw ApiException(
            response['message']?.toString() ??
                'Check your main inventory assignment in the web dashboard.',
          );
        }
        inventory = assigned;
      }
      if (!mounted) return;
      if (!_sessionCanScan(inventory)) {
        throw ApiException(_sessionScanHint(inventory));
      }
      Navigator.of(context).pushReplacement(
        MaterialPageRoute(
          builder: (_) => AssetScannerScreen(
            session: inventory,
            selectedNavIndex: (widget.helperToken ?? '').isNotEmpty
                ? -1
                : _clerkScanTab,
            helperToken: widget.helperToken,
            helperName: widget.helperName,
            api: widget.api,
          ),
        ),
      );
    } on ApiException catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(error.message)));
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Cannot check the inventory assignment. Check your connection and try again.',
            ),
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _openingScan = false);
    }
  }

  void _handleClerkNavigation(int index) {
    switch (index) {
      case 0:
        Navigator.of(context).pop();
        break;
      case _clerkScanTab:
        _openScan();
        break;
      case _clerkHistoryTab:
        break;
    }
  }

  @override
  Widget build(BuildContext context) {
    final failed = _pendingRecords
        .where((item) => item['upload_state'] == 'Needs attention')
        .length;
    final pending = _pendingRecords.length - failed;
    return _InventoryPage(
      child: Scaffold(
        backgroundColor: _appBackground,
        appBar: AppBar(
          title: const Text('Scan history'),
          automaticallyImplyLeading: widget.selectedNavIndex < 0,
          actions: [
            IconButton(
              onPressed: _loading ? null : _loadScans,
              icon: const Icon(Icons.refresh),
              tooltip: 'Refresh scans',
            ),
          ],
        ),
        bottomNavigationBar: widget.selectedNavIndex >= 0
            ? _clerkNavigationBar(
                selectedIndex: widget.selectedNavIndex,
                onDestinationSelected: _handleClerkNavigation,
              )
            : null,
        body: RefreshIndicator(
          onRefresh: _loadScans,
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.all(20),
            children: [
              Text(
                widget.session['session_name']?.toString() ??
                    'Inventory session',
                style: const TextStyle(
                  fontSize: 22,
                  fontWeight: FontWeight.w800,
                  color: _appText,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                (widget.helperToken ?? '').isNotEmpty
                    ? 'Your scans in this session.'
                    : 'All scans in this session, including your team.',
                style: const TextStyle(color: _appMutedText),
              ),
              const SizedBox(height: 16),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  _StatusPill(status: '${_records.length} synced'),
                  _StatusPill(status: '$pending pending upload'),
                  if (failed > 0) _StatusPill(status: '$failed need attention'),
                ],
              ),
              const SizedBox(height: 8),
              const Text(
                'Pending uploads are saved on this device.',
                style: TextStyle(color: _appMutedText, fontSize: 12),
              ),
              if (_error.isNotEmpty) ...[
                const SizedBox(height: 16),
                _MessageBox(message: _error, danger: true),
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton(
                    onPressed: _loading ? null : _loadScans,
                    child: const Text('Retry'),
                  ),
                ),
              ],
              if (_loading)
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 16),
                  child: LinearProgressIndicator(),
                ),
              const SizedBox(height: 16),
              if (!_loading &&
                  _error.isEmpty &&
                  _records.isEmpty &&
                  _pendingRecords.isEmpty)
                _InventoryEmptyState(
                  title: 'No scans yet',
                  message: _sessionCanScan(widget.session)
                      ? 'Scanned assets will appear here.'
                      : _sessionScanHint(widget.session),
                  action: _sessionCanScan(widget.session)
                      ? FilledButton.icon(
                          onPressed: _openingScan ? null : _openScan,
                          icon: const Icon(Icons.qr_code_scanner),
                          label: const Text('Scan an asset'),
                        )
                      : null,
                ),
              ..._pendingRecords.map(
                (record) => _RecentScanCard(record: record),
              ),
              ..._records.map((record) => _RecentScanCard(record: record)),
            ],
          ),
        ),
      ),
    );
  }
}

class _RecentScanCard extends StatelessWidget {
  const _RecentScanCard({required this.record});

  final Map<String, dynamic> record;

  @override
  Widget build(BuildContext context) {
    final title =
        record['asset_name']?.toString() ??
        record['qr_code_string']?.toString() ??
        '-';
    final propertyNumber =
        record['property_number']?.toString() ??
        record['qr_code_string']?.toString() ??
        '-';
    final status = record['scan_status_label']?.toString();

    return Card(
      elevation: 0,
      margin: const EdgeInsets.only(bottom: 12),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: Color(0xFFE2E8F0)),
      ),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              title,
              style: const TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w800,
                color: _appText,
              ),
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                _StatusPill(
                  status: record['upload_state']?.toString() ?? 'Synced',
                ),
                if (status != null && status.isNotEmpty)
                  _StatusPill(status: status),
              ],
            ),
            if ((record['sync_error']?.toString() ?? '').isNotEmpty) ...[
              const SizedBox(height: 10),
              Text(
                record['sync_error'].toString(),
                style: const TextStyle(color: Color(0xFF991B1B)),
              ),
            ],
            const SizedBox(height: 8),
            Text(
              propertyNumber,
              style: const TextStyle(
                color: Color(0xFF475569),
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 10),
            _PreviewLine(
              label: 'Location',
              value: record['scanned_location_name']?.toString() ?? '-',
            ),
            _PreviewLine(
              label: 'Condition',
              value: record['observed_condition_label']?.toString() ?? '-',
            ),
            _PreviewLine(
              label: 'Scanned By',
              value: record['scanned_by_name']?.toString() ?? '-',
            ),
            _PreviewLine(
              label: 'Date/Time',
              value: record['scanned_at']?.toString() ?? '-',
            ),
            if ((record['remarks']?.toString() ?? '').trim().isNotEmpty)
              _PreviewLine(
                label: 'Remarks',
                value: record['remarks']?.toString() ?? '-',
              ),
          ],
        ),
      ),
    );
  }
}

class _AssetPreviewCard extends StatelessWidget {
  const _AssetPreviewCard({required this.preview});

  final Map<String, dynamic> preview;

  @override
  Widget build(BuildContext context) {
    final found = preview['asset_found'] == true;
    final duplicate = _intValue(preview['is_duplicate']) == 1;

    return Card(
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: BorderSide(
          color: duplicate
              ? const Color(0xFFF59E0B)
              : found
              ? const Color(0xFF86EFAC)
              : const Color(0xFFFCA5A5),
        ),
      ),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    preview['asset_name']?.toString() ?? '-',
                    style: const TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w800,
                      color: Color(0xFF1E293B),
                    ),
                  ),
                ),
                _StatusPill(
                  status: preview['status_label']?.toString() ?? 'Preview',
                ),
              ],
            ),
            const SizedBox(height: 12),
            _PreviewLine(
              label: 'Property No.',
              value: preview['property_number']?.toString() ?? '-',
            ),
            _PreviewLine(
              label: 'QR Code',
              value: preview['qr_code_string']?.toString() ?? '-',
            ),
            _PreviewLine(
              label: 'Expected Location',
              value: preview['expected_location']?.toString() ?? '-',
            ),
            _PreviewLine(
              label: 'Recorded Condition',
              value: preview['recorded_condition']?.toString() ?? '-',
            ),
            if (duplicate) ...[
              const SizedBox(height: 8),
              Text(
                'Already scanned by ${preview['duplicate_scanned_by'] ?? 'another clerk'} at ${preview['duplicate_scanned_at'] ?? '-'}',
                style: const TextStyle(
                  color: Color(0xFF92400E),
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _PreviewLine extends StatelessWidget {
  const _PreviewLine({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 150,
            child: Text(
              label,
              style: const TextStyle(
                color: Color(0xFF64748B),
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
          Expanded(
            child: Text(
              value,
              style: const TextStyle(
                color: Color(0xFF1E293B),
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _StatusPill extends StatelessWidget {
  const _StatusPill({required this.status});

  final String status;

  @override
  Widget build(BuildContext context) {
    final normalized = status.toLowerCase();
    final isGood =
        normalized == 'ongoing' ||
        normalized == 'joined' ||
        normalized == 'matched' ||
        normalized == 'saved' ||
        normalized.endsWith('synced');
    final isWarning =
        normalized.contains('duplicate') ||
        normalized.contains('mismatch') ||
        normalized.contains('unregistered') ||
        normalized.contains('pending') ||
        normalized == 'paused';
    final isDanger =
        normalized.contains('attention') || normalized.contains('failed');
    final Color background = isDanger
        ? const Color(0xFFFEE2E2)
        : isGood
        ? const Color(0xFFDCFCE7)
        : isWarning
        ? const Color(0xFFFEF3C7)
        : const Color(0xFFDBEAFE);
    final Color foreground = isDanger
        ? const Color(0xFF991B1B)
        : isGood
        ? const Color(0xFF166534)
        : isWarning
        ? const Color(0xFF92400E)
        : const Color(0xFF1D4ED8);

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        status,
        style: TextStyle(
          color: foreground,
          fontSize: 12,
          fontWeight: FontWeight.w800,
        ),
      ),
    );
  }
}

class _MessageBox extends StatelessWidget {
  const _MessageBox({required this.message, this.danger = false});

  final String message;
  final bool danger;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: danger ? const Color(0xFFFEE2E2) : const Color(0xFFEFF6FF),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(
          color: danger ? const Color(0xFFFECACA) : const Color(0xFFBFDBFE),
        ),
      ),
      child: Text(
        message,
        style: TextStyle(
          color: danger ? const Color(0xFF991B1B) : const Color(0xFF1E40AF),
        ),
      ),
    );
  }
}

int _intValue(Object? value) {
  if (value is int) return value;
  if (value is num) return value.toInt();
  return int.tryParse(value?.toString() ?? '') ?? 0;
}

String _maintenanceStatus(Map<String, dynamic> log) {
  final status =
      log['maintenance_status']?.toString().trim().toLowerCase() ?? '';
  if (status == 'reported') return 'requested';
  if ([
    'requested',
    'scheduled',
    'ongoing',
    'resolved',
    'beyond_repair',
    'declined',
  ].contains(status)) {
    return status;
  }
  return 'requested';
}

String _maintenanceStatusLabel(String status) {
  switch (status) {
    case 'scheduled':
      return 'Scheduled';
    case 'ongoing':
      return 'Ongoing';
    case 'resolved':
      return 'Resolved';
    case 'beyond_repair':
      return 'Beyond Repair';
    case 'declined':
      return 'Declined';
    default:
      return 'Requested';
  }
}

String _dateString(DateTime date) {
  final month = date.month.toString().padLeft(2, '0');
  final day = date.day.toString().padLeft(2, '0');
  return '${date.year}-$month-$day';
}

String _todayDateString() {
  return _dateString(DateTime.now());
}

double _doubleValue(Object? value) {
  if (value is double) return value;
  if (value is num) return value.toDouble();
  return double.tryParse(value?.toString() ?? '') ?? 0;
}

String _formatPhpAmount(Object? value) {
  final amount = _doubleValue(value);
  if (amount <= 0) return '-';
  final whole = amount.truncate().toString();
  final buffer = StringBuffer();
  for (var i = 0; i < whole.length; i++) {
    if (i > 0 && (whole.length - i) % 3 == 0) {
      buffer.write(',');
    }
    buffer.write(whole[i]);
  }
  final cents = ((amount - amount.truncate()) * 100).round();
  return 'PHP ${buffer.toString()}.${cents.toString().padLeft(2, '0')}';
}

class _InspectorAssignmentSummary extends StatelessWidget {
  const _InspectorAssignmentSummary({required this.assignment});

  final Map<String, dynamic> assignment;

  @override
  Widget build(BuildContext context) {
    final reason = assignment['reason_for_inspection']?.toString().trim() ?? '';
    final status = assignment['status']?.toString() ?? 'Assigned';

    return Card(
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: _appBorder),
      ),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Icon(Icons.assignment_outlined, color: _appPrimary),
                const SizedBox(width: 10),
                const Expanded(
                  child: Text(
                    'Assignment Details',
                    style: TextStyle(
                      color: _appText,
                      fontSize: 16,
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                ),
                _StatusPill(status: status),
              ],
            ),
            const SizedBox(height: 12),
            _PreviewLine(
              label: 'Reason',
              value: reason.isEmpty ? 'No reason provided.' : reason,
            ),
            _PreviewLine(
              label: 'Priority',
              value: assignment['priority']?.toString() ?? 'Normal',
            ),
            _PreviewLine(
              label: 'Assigned By',
              value: assignment['assigned_by_name']?.toString() ?? '-',
            ),
            _PreviewLine(
              label: 'Assigned Date',
              value: (assignment['assigned_date']?.toString() ?? '-')
                  .split(' ')
                  .first,
            ),
          ],
        ),
      ),
    );
  }
}

class _InspectorHistorySection extends StatelessWidget {
  const _InspectorHistorySection({
    required this.previousInspections,
    required this.maintenanceHistory,
  });

  final List<Map<String, dynamic>> previousInspections;
  final List<Map<String, dynamic>> maintenanceHistory;

  @override
  Widget build(BuildContext context) {
    final hasInspections = previousInspections.isNotEmpty;
    final hasMaintenance = maintenanceHistory.isNotEmpty;

    return Card(
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: _appBorder),
      ),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Row(
              children: [
                Icon(Icons.history, color: _appPrimary),
                SizedBox(width: 10),
                Text(
                  'Asset History',
                  style: TextStyle(
                    color: _appText,
                    fontSize: 16,
                    fontWeight: FontWeight.w900,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            Text(
              'Previous Inspections',
              style: TextStyle(
                color: hasInspections ? _appText : _appMutedText,
                fontWeight: FontWeight.w900,
              ),
            ),
            const SizedBox(height: 8),
            if (hasInspections)
              ...previousInspections
                  .take(3)
                  .map(
                    (record) => _InspectorHistoryItem(
                      icon: Icons.fact_check_outlined,
                      title:
                          record['observed_condition_label']?.toString() ??
                          'Inspection',
                      subtitle: record['findings']?.toString() ?? '-',
                      meta: (record['inspection_date']?.toString() ?? '-')
                          .split(' ')
                          .first,
                    ),
                  )
            else
              const Text(
                'No previous inspection records.',
                style: TextStyle(color: _appMutedText),
              ),
            const SizedBox(height: 14),
            Text(
              'Maintenance History',
              style: TextStyle(
                color: hasMaintenance ? _appText : _appMutedText,
                fontWeight: FontWeight.w900,
              ),
            ),
            const SizedBox(height: 8),
            if (hasMaintenance)
              ...maintenanceHistory
                  .take(3)
                  .map(
                    (log) => _InspectorHistoryItem(
                      icon: Icons.build_outlined,
                      title:
                          log['maintenance_type']?.toString() ??
                          log['maintenance_status']?.toString() ??
                          'Maintenance',
                      subtitle:
                          log['remarks']?.toString() ??
                          log['work_done']?.toString() ??
                          '-',
                      meta:
                          (log['maintenance_date']?.toString() ??
                                  log['created_at']?.toString() ??
                                  '-')
                              .split(' ')
                              .first,
                    ),
                  )
            else
              const Text(
                'No maintenance records.',
                style: TextStyle(color: _appMutedText),
              ),
          ],
        ),
      ),
    );
  }
}

class _InspectorHistoryItem extends StatelessWidget {
  const _InspectorHistoryItem({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.meta,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final String meta;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, color: _appMutedText, size: 20),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title.isEmpty ? '-' : title,
                  style: const TextStyle(
                    color: _appText,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  subtitle.isEmpty ? '-' : subtitle,
                  style: const TextStyle(color: _appMutedText),
                  maxLines: 3,
                  overflow: TextOverflow.ellipsis,
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          Text(
            meta.isEmpty ? '-' : meta,
            style: const TextStyle(
              color: _appMutedText,
              fontSize: 12,
              fontWeight: FontWeight.w700,
            ),
          ),
        ],
      ),
    );
  }
}

class _InspectorAssetSummary extends StatelessWidget {
  const _InspectorAssetSummary({required this.asset});

  final Map<String, dynamic> asset;

  @override
  Widget build(BuildContext context) {
    return Card(
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: const BorderSide(color: Color(0xFFE2E8F0)),
      ),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              asset['asset_name']?.toString() ?? 'Asset',
              style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
            ),
            const SizedBox(height: 10),
            _PreviewLine(
              label: 'Property Number',
              value: asset['property_number']?.toString() ?? '-',
            ),
            _PreviewLine(
              label: 'Serial Number',
              value: asset['serial_number']?.toString() ?? '-',
            ),
            _PreviewLine(
              label: 'Description',
              value: asset['description']?.toString() ?? '-',
            ),
            _PreviewLine(
              label: 'Classification',
              value: asset['classification_name']?.toString() ?? '-',
            ),
            _PreviewLine(
              label: 'Recorded Condition',
              value: asset['condition_label']?.toString() ?? '-',
            ),
            _PreviewLine(
              label: 'Amount',
              value: _formatPhpAmount(asset['asset_value']),
            ),
            _PreviewLine(
              label: 'Current Location',
              value: asset['current_location']?.toString() ?? '-',
            ),
            _PreviewLine(
              label: 'Accountable Person',
              value: asset['accountable_person']?.toString() ?? '-',
            ),
          ],
        ),
      ),
    );
  }
}

class _HomeActionCard extends StatelessWidget {
  const _HomeActionCard({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Card(
      elevation: 0,
      margin: const EdgeInsets.only(bottom: 12),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: Color(0xFFE2E8F0)),
      ),
      child: ListTile(
        onTap: onTap,
        contentPadding: const EdgeInsets.symmetric(
          horizontal: 16,
          vertical: 10,
        ),
        leading: CircleAvatar(
          backgroundColor: const Color(0xFFEDE9FE),
          foregroundColor: const Color(0xFF3B1F82),
          child: Icon(icon),
        ),
        title: Text(title, style: const TextStyle(fontWeight: FontWeight.w800)),
        subtitle: Text(subtitle),
        trailing: const Icon(Icons.chevron_right),
      ),
    );
  }
}
