import 'dart:convert';
import 'dart:math';

import 'package:flutter/material.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api_service.dart';

part 'app_theme.dart';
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
        icon: Icon(Icons.link),
        selectedIcon: Icon(Icons.link),
        label: 'Session',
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
    setState(() {
      _testing = true;
      _message = '';
      _messageDanger = false;
    });

    try {
      final response = await ApiService.withBaseUrl(normalized).health();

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
  final TextEditingController _usernameController = TextEditingController(
    text: 'clerk_inventory',
  );
  final TextEditingController _passwordController = TextEditingController(
    text: 'password123',
  );

  bool _loading = false;
  bool _showPassword = false;
  String _error = '';
  String _serverUrl = ApiService.defaultBaseUrl;

  @override
  void initState() {
    super.initState();
    _loadServerUrl();
  }

  Future<void> _loadServerUrl() async {
    final url = await ApiService.currentBaseUrl();
    if (!mounted) return;
    setState(() => _serverUrl = url);
  }

  @override
  void dispose() {
    _usernameController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  Future<void> _login() async {
    final username = _usernameController.text.trim();
    final password = _passwordController.text;

    if (username.isEmpty || password.isEmpty) {
      setState(() => _error = 'Please enter username and password.');
      return;
    }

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
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _error = 'Unable to connect to the API. ${error.toString()}';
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
      _error = '';
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF5F3FF),
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(20),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Card(
                elevation: 0,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(18),
                  side: const BorderSide(color: Color(0xFFE3DAFF)),
                ),
                child: Padding(
                  padding: const EdgeInsets.all(22),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const Icon(
                        Icons.qr_code_scanner,
                        size: 54,
                        color: Color(0xFF3B1F82),
                      ),
                      const SizedBox(height: 12),
                      const Text(
                        'PCPE Inventory Scanner',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontSize: 24,
                          fontWeight: FontWeight.w800,
                          color: Color(0xFF1E293B),
                        ),
                      ),
                      const SizedBox(height: 6),
                      const Text(
                        'Sign in as Clerk Inventory, Technician, or Inspector to scan assigned work.',
                        textAlign: TextAlign.center,
                        style: TextStyle(color: Color(0xFF64748B)),
                      ),
                      const SizedBox(height: 24),
                      TextField(
                        controller: _usernameController,
                        textInputAction: TextInputAction.next,
                        decoration: const InputDecoration(
                          labelText: 'Username',
                          prefixIcon: Icon(Icons.person_outline),
                        ),
                      ),
                      const SizedBox(height: 14),
                      TextField(
                        controller: _passwordController,
                        obscureText: !_showPassword,
                        onSubmitted: (_) => _loading ? null : _login(),
                        decoration: InputDecoration(
                          labelText: 'Password',
                          prefixIcon: const Icon(Icons.lock_outline),
                          suffixIcon: IconButton(
                            onPressed: () =>
                                setState(() => _showPassword = !_showPassword),
                            icon: Icon(
                              _showPassword
                                  ? Icons.visibility_off
                                  : Icons.visibility,
                            ),
                          ),
                        ),
                      ),
                      if (_error.isNotEmpty) ...[
                        const SizedBox(height: 14),
                        Container(
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: const Color(0xFFFEE2E2),
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(color: const Color(0xFFFCA5A5)),
                          ),
                          child: Text(
                            _error,
                            style: const TextStyle(color: Color(0xFFB91C1C)),
                          ),
                        ),
                      ],
                      const SizedBox(height: 20),
                      LayoutBuilder(
                        builder: (context, constraints) {
                          final compact = constraints.maxWidth < 140;
                          final icon = _loading
                              ? const SizedBox(
                                  width: 18,
                                  height: 18,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                    color: Colors.white,
                                  ),
                                )
                              : const Icon(Icons.login);

                          if (compact) {
                            return FilledButton(
                              onPressed: _loading ? null : _login,
                              child: icon,
                            );
                          }

                          return FilledButton.icon(
                            onPressed: _loading ? null : _login,
                            icon: icon,
                            label: Text(_loading ? 'Signing in...' : 'Log In'),
                          );
                        },
                      ),
                      const SizedBox(height: 10),
                      LayoutBuilder(
                        builder: (context, constraints) {
                          final compact = constraints.maxWidth < 170;

                          final onPressed = _loading
                              ? null
                              : () {
                                  Navigator.of(context).push(
                                    MaterialPageRoute(
                                      builder: (_) => const HelperJoinScreen(),
                                    ),
                                  );
                                };

                          if (compact) {
                            return OutlinedButton(
                              onPressed: onPressed,
                              child: const Icon(Icons.group_add_outlined),
                            );
                          }

                          return OutlinedButton.icon(
                            onPressed: onPressed,
                            icon: const Icon(Icons.group_add_outlined),
                            label: const Text('Join as Helper'),
                          );
                        },
                      ),
                      const SizedBox(height: 12),
                      TextButton.icon(
                        onPressed: _loading ? null : _openServerSettings,
                        icon: const Icon(Icons.settings_ethernet),
                        label: Text(_serverUrl),
                      ),
                      const SizedBox(height: 4),
                      const Text(
                        'Demo clerk: clerk_inventory / password123',
                        textAlign: TextAlign.center,
                        style: TextStyle(color: Color(0xFF64748B)),
                      ),
                      const SizedBox(height: 4),
                      const Text(
                        'Technician: tech_legacy_3',
                        textAlign: TextAlign.center,
                        style: TextStyle(color: Color(0xFF64748B)),
                      ),
                      const SizedBox(height: 4),
                      const Text(
                        'Use the password assigned when the account was created.',
                        textAlign: TextAlign.center,
                        style: TextStyle(color: Color(0xFF64748B)),
                      ),
                    ],
                  ),
                ),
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

class InspectorHomeScreen extends StatefulWidget {
  const InspectorHomeScreen({super.key, required this.user});

  final Map<String, dynamic> user;

  @override
  State<InspectorHomeScreen> createState() => _InspectorHomeScreenState();
}

class _InspectorHomeScreenState extends State<InspectorHomeScreen> {
  final ApiService _api = ApiService();
  final ScrollController _scrollController = ScrollController();
  final GlobalKey _assignmentsKey = GlobalKey();
  bool _loading = true;
  String _message = '';
  bool _messageDanger = false;
  int _selectedIndex = 0;
  Map<String, dynamic> _stats = {};
  List<Map<String, dynamic>> _assignments = [];

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _scrollController.dispose();
    super.dispose();
  }

  void _scrollHomeToTop() {
    if (!_scrollController.hasClients) return;
    _scrollController.animateTo(
      0,
      duration: const Duration(milliseconds: 280),
      curve: Curves.easeOutCubic,
    );
  }

  void _scrollToAssignments() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final context = _assignmentsKey.currentContext;
      if (context == null) return;

      Scrollable.ensureVisible(
        context,
        duration: const Duration(milliseconds: 320),
        curve: Curves.easeOutCubic,
        alignment: 0.08,
      );
    });
  }

  void _handleNavigation(int index) {
    setState(() => _selectedIndex = index);

    if (index == 0) {
      _scrollHomeToTop();
      return;
    }

    _scrollToAssignments();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _message = '';
      _messageDanger = false;
    });

    try {
      final dashboard = await _api.getInspectionDashboard();
      final assignments = await _api.getInspectionAssignments();
      if (!mounted) return;
      setState(() {
        _stats = Map<String, dynamic>.from(dashboard['stats'] ?? {});
        _assignments = (assignments['assignments'] as List? ?? [])
            .whereType<Map>()
            .map((item) => Map<String, dynamic>.from(item))
            .where(
              (item) => ![
                'Completed',
                'Cancelled',
              ].contains(item['status']?.toString() ?? ''),
            )
            .toList();
      });
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() {
        _message = error.message;
        _messageDanger = true;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _message = 'Unable to load inspections. ${error.toString()}';
        _messageDanger = true;
      });
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _openInspection(Map<String, dynamic> assignment) async {
    final id = _intValue(assignment['inspection_assignment_id']);
    if (id <= 0) return;

    setState(() {
      _loading = true;
      _message = '';
    });

    try {
      if ((assignment['status']?.toString() ?? '') == 'Assigned') {
        await _api.startInspection(id);
      }
      final detail = await _api.getInspectionDetail(id);
      if (!mounted) return;
      await Navigator.of(context).push(
        MaterialPageRoute(
          builder: (_) => InspectorInspectionScreen(detail: detail),
        ),
      );
      if (mounted) _load();
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() {
        _message = error.message;
        _messageDanger = true;
      });
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final inspectorName =
        widget.user['full_name']?.toString() ??
        widget.user['username']?.toString() ??
        'Inspector';

    return Scaffold(
      backgroundColor: _appBackground,
      appBar: AppBar(
        title: const Text('Inspector'),
        actions: [
          IconButton(
            tooltip: 'Log Out',
            onPressed: () => _logout(context),
            icon: const Icon(Icons.logout),
          ),
        ],
      ),
      bottomNavigationBar: _inspectorNavigationBar(
        selectedIndex: _selectedIndex,
        onDestinationSelected: _handleNavigation,
      ),
      body: RefreshIndicator(
        onRefresh: _load,
        child: ListView(
          controller: _scrollController,
          padding: const EdgeInsets.all(18),
          children: [
            Card(
              elevation: 0,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(16),
                side: const BorderSide(color: _appBorder),
              ),
              child: Padding(
                padding: const EdgeInsets.all(18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Signed in as',
                      style: TextStyle(
                        color: _appMutedText,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      inspectorName,
                      style: const TextStyle(
                        fontSize: 22,
                        fontWeight: FontWeight.w800,
                        color: _appText,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      widget.user['user_type']?.toString() ?? 'Inspector',
                      style: const TextStyle(color: _appMutedText),
                    ),
                    const SizedBox(height: 12),
                    const _ModePill(
                      icon: Icons.verified_user_outlined,
                      label: 'Inspector Mode',
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 12),
            Card(
              elevation: 0,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(16),
                side: const BorderSide(color: _appBorder),
              ),
              child: Padding(
                padding: const EdgeInsets.all(18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        const Icon(
                          Icons.assignment_turned_in_outlined,
                          color: _appPrimary,
                        ),
                        const SizedBox(width: 10),
                        const Expanded(
                          child: Text(
                            'Inspection Work',
                            style: TextStyle(
                              fontWeight: FontWeight.w800,
                              color: _appText,
                            ),
                          ),
                        ),
                        IconButton(
                          tooltip: 'Refresh',
                          onPressed: _loading ? null : _load,
                          icon: const Icon(Icons.refresh),
                        ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    const Text(
                      'Assigned inspection work',
                      style: TextStyle(color: _appMutedText),
                    ),
                    const SizedBox(height: 14),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        _InspectorStatPill(
                          label: 'Pending',
                          value: _intValue(_stats['pending']),
                        ),
                        _InspectorStatPill(
                          label: 'In Progress',
                          value: _intValue(_stats['in_progress']),
                        ),
                        _InspectorStatPill(
                          label: 'Completed',
                          value: _intValue(_stats['completed']),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 18),
            if (_message.isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: _MessageBox(message: _message, danger: _messageDanger),
              ),
            Row(
              key: _assignmentsKey,
              children: [
                const Expanded(
                  child: Text(
                    'Active Assignments',
                    style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
                  ),
                ),
                if (_loading)
                  const SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  ),
              ],
            ),
            const SizedBox(height: 10),
            if (!_loading && _assignments.isEmpty)
              const _InspectorEmptyCard()
            else
              ..._assignments.map(
                (assignment) => _InspectorAssignmentCard(
                  assignment: assignment,
                  onInspect: () => _openInspection(assignment),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class InspectorInspectionScreen extends StatefulWidget {
  const InspectorInspectionScreen({super.key, required this.detail});

  final Map<String, dynamic> detail;

  @override
  State<InspectorInspectionScreen> createState() =>
      _InspectorInspectionScreenState();
}

class _InspectorInspectionScreenState extends State<InspectorInspectionScreen> {
  final ApiService _api = ApiService();
  final MobileScannerController _scannerController = MobileScannerController();
  final TextEditingController _qrController = TextEditingController();
  final TextEditingController _locationController = TextEditingController();
  final TextEditingController _findingsController = TextEditingController();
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
    _qrController.dispose();
    _locationController.dispose();
    _findingsController.dispose();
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
            ? _ScanResult.success(
                title: 'Asset Verified',
                message: _message,
              )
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
        title: const Text('Submit Inspection?'),
        content: Text(
          isApproved
              ? 'Submit this inspection result as verified?'
              : 'Some verification checks are not marked. Submit this inspection result with exceptions?',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Review'),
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
              : Icon(
                  Icons.qr_code_scanner,
                ),
          label: Text(
            _saving
                ? 'Verifying'
                : 'Verify Assigned Asset',
          ),
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final title = _asset['asset_name']?.toString() ?? 'Asset Inspection';
    return Scaffold(
      appBar: AppBar(title: Text(title)),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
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
                  : (value) =>
                        setState(() => _conditionId = value ?? _conditionId),
            ),
            const SizedBox(height: 14),
            TextField(
              controller: _locationController,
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
              title: Text(_isRegistrationInspection ? 'Identity verified' : 'Identity verified by asset scan'),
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
            TextField(
              controller: _findingsController,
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
              minLines: 3,
              maxLines: 5,
              decoration: const InputDecoration(
                labelText: 'Remarks',
                alignLabelWithHint: true,
              ),
            ),
            const SizedBox(height: 18),
            FilledButton.icon(
              onPressed: _saving ? null : _submit,
              icon: _saving
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Icon(Icons.send),
              label: Text(_saving ? 'Submitting' : 'Submit Inspection'),
            ),
          ],
        ],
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
  const ScannerHomeScreen({super.key, required this.user});

  final Map<String, dynamic> user;

  @override
  State<ScannerHomeScreen> createState() => _ScannerHomeScreenState();
}

class _ScannerHomeScreenState extends State<ScannerHomeScreen> {
  final ApiService _api = ApiService();
  final ScrollController _scrollController = ScrollController();

  Map<String, dynamic>? _joinedSession;
  bool _loadingSession = true;
  String _sessionError = '';
  int _selectedIndex = 0;

  @override
  void initState() {
    super.initState();
    _loadCurrentSession();
  }

  @override
  void dispose() {
    _scrollController.dispose();
    super.dispose();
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

  Future<void> _loadCurrentSession() async {
    setState(() {
      _loadingSession = true;
      _sessionError = '';
    });

    try {
      final response = await _api.getCurrentSession();
      final joined = response['joined_session'];

      if (!mounted) return;
      setState(() {
        _joinedSession = joined is Map
            ? Map<String, dynamic>.from(joined)
            : null;
      });
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() => _sessionError = error.message);
    } finally {
      if (mounted) {
        setState(() => _loadingSession = false);
      }
    }
  }

  String get _fullName {
    final first = widget.user['first_name']?.toString() ?? '';
    final last = widget.user['last_name']?.toString() ?? '';
    final name = '$first $last'.trim();
    return name.isEmpty ? widget.user['username']?.toString() ?? 'Clerk' : name;
  }

  String get _joinedSessionName {
    return _joinedSession?['session_name']?.toString() ?? 'No joined session';
  }

  String get _joinedSessionScope {
    return _joinedSession?['scope_label']?.toString() ??
        _joinedSession?['scope_value']?.toString() ??
        'Join a session before scanning assets.';
  }

  Future<void> _openJoinSession() async {
    final joined = await Navigator.of(context).push<Map<String, dynamic>>(
      MaterialPageRoute(
        builder: (_) => JoinSessionScreen(currentSession: _joinedSession),
      ),
    );

    if (joined != null && mounted) {
      setState(() => _joinedSession = joined);
    } else if (mounted) {
      _loadCurrentSession();
    }

    if (mounted) {
      setState(() => _selectedIndex = 0);
      _scrollHomeToTop();
    }
  }

  void _openAssetScanner() {
    if (_joinedSession == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Join a session before scanning.')),
      );
      return;
    }

    Navigator.of(context)
        .push(
          MaterialPageRoute(
            builder: (_) => AssetScannerScreen(
              session: _joinedSession!,
              selectedNavIndex: 2,
            ),
          ),
        )
        .then((_) {
          if (!mounted) return;
          setState(() => _selectedIndex = 0);
          _scrollHomeToTop();
          _loadCurrentSession();
        });
  }

  void _openRecentScans() {
    if (_joinedSession == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Join a session before viewing scans.')),
      );
      return;
    }

    Navigator.of(context)
        .push(
          MaterialPageRoute(
            builder: (_) => RecentScansScreen(
              session: _joinedSession!,
              selectedNavIndex: 3,
            ),
          ),
        )
        .then((_) {
          if (!mounted) return;
          setState(() => _selectedIndex = 0);
          _scrollHomeToTop();
        });
  }

  void _handleNavigation(int index) {
    if (index == 0) {
      setState(() => _selectedIndex = 0);
      _scrollHomeToTop();
      return;
    }

    setState(() => _selectedIndex = index);

    switch (index) {
      case 1:
        _openJoinSession();
        break;
      case 2:
        _openAssetScanner();
        break;
      case 3:
        _openRecentScans();
        break;
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        title: const Text('Inventory Mode'),
        backgroundColor: const Color(0xFF3B1F82),
        foregroundColor: Colors.white,
        actions: [
          IconButton(
            onPressed: () => _logout(context),
            icon: const Icon(Icons.logout),
            tooltip: 'Log Out',
          ),
        ],
      ),
      bottomNavigationBar: _clerkNavigationBar(
        selectedIndex: _selectedIndex,
        onDestinationSelected: _handleNavigation,
      ),
      body: RefreshIndicator(
        onRefresh: _loadCurrentSession,
        child: ListView(
          controller: _scrollController,
          padding: const EdgeInsets.all(18),
          children: [
            Card(
              elevation: 0,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(16),
                side: const BorderSide(color: Color(0xFFE2E8F0)),
              ),
              child: Padding(
                padding: const EdgeInsets.all(18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Signed in as',
                      style: TextStyle(
                        color: Color(0xFF64748B),
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      _fullName,
                      style: const TextStyle(
                        fontSize: 22,
                        fontWeight: FontWeight.w800,
                        color: Color(0xFF1E293B),
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      widget.user['user_type']?.toString() ?? 'Clerk Inventory',
                      style: const TextStyle(color: Color(0xFF64748B)),
                    ),
                    const SizedBox(height: 12),
                    const _ModePill(
                      icon: Icons.inventory_2_outlined,
                      label: 'Inventory Mode',
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 12),
            Card(
              elevation: 0,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(16),
                side: const BorderSide(color: Color(0xFFE2E8F0)),
              ),
              child: Padding(
                padding: const EdgeInsets.all(18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        const Icon(
                          Icons.assignment_turned_in_outlined,
                          color: Color(0xFF3B1F82),
                        ),
                        const SizedBox(width: 10),
                        const Expanded(
                          child: Text(
                            'Current Session',
                            style: TextStyle(
                              fontWeight: FontWeight.w800,
                              color: Color(0xFF1E293B),
                            ),
                          ),
                        ),
                        if (_loadingSession)
                          const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          ),
                        IconButton(
                          onPressed: _loadingSession
                              ? null
                              : _loadCurrentSession,
                          icon: const Icon(Icons.refresh),
                          tooltip: 'Refresh',
                        ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    Text(
                      _joinedSessionName,
                      style: const TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w800,
                        color: Color(0xFF1E293B),
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      _sessionError.isNotEmpty
                          ? _sessionError
                          : _joinedSessionScope,
                      style: TextStyle(
                        color: _sessionError.isNotEmpty
                            ? const Color(0xFFB91C1C)
                            : const Color(0xFF64748B),
                      ),
                    ),
                    if (_joinedSession != null) ...[
                      const SizedBox(height: 12),
                      ClipRRect(
                        borderRadius: BorderRadius.circular(999),
                        child: LinearProgressIndicator(
                          minHeight: 8,
                          value:
                              _doubleValue(
                                _joinedSession!['completion_percent'],
                              ) /
                              100,
                          backgroundColor: const Color(0xFFE2E8F0),
                        ),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        '${_intValue(_joinedSession!['unique_scanned_assets'])}/${_intValue(_joinedSession!['target_assets'])} counted (${_doubleValue(_joinedSession!['completion_percent']).toStringAsFixed(1)}%)',
                        style: const TextStyle(
                          color: Color(0xFF475569),
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
            const SizedBox(height: 12),
            _HomeActionCard(
              icon: Icons.link,
              title: 'Join Inventory Session',
              subtitle: 'Choose the active session assigned to you.',
              onTap: _openJoinSession,
            ),
            _HomeActionCard(
              icon: Icons.list_alt,
              title: 'Recent Scans',
              subtitle: 'View scans saved by you and your assigned team.',
              onTap: _openRecentScans,
            ),
          ],
        ),
      ),
    );
  }
}

class TechnicianHomeScreen extends StatefulWidget {
  const TechnicianHomeScreen({super.key, required this.user});

  final Map<String, dynamic> user;

  @override
  State<TechnicianHomeScreen> createState() => _TechnicianHomeScreenState();
}

class _TechnicianHomeScreenState extends State<TechnicianHomeScreen> {
  final ApiService _api = ApiService();
  final ScrollController _scrollController = ScrollController();

  bool _loading = true;
  String _error = '';
  List<Map<String, dynamic>> _logs = [];
  int _selectedIndex = 0;

  @override
  void initState() {
    super.initState();
    _loadMaintenance();
  }

  @override
  void dispose() {
    _scrollController.dispose();
    super.dispose();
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

  Future<void> _loadMaintenance() async {
    setState(() {
      _loading = true;
      _error = '';
    });

    try {
      final response = await _api.getMaintenanceLogs();
      final rawLogs = response['maintenance_logs'];

      if (!mounted) return;
      setState(() {
        _logs = rawLogs is List
            ? rawLogs
                  .whereType<Map>()
                  .map((item) => Map<String, dynamic>.from(item))
                  .toList()
            : [];
      });
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() => _error = error.message);
    } finally {
      if (mounted) {
        setState(() => _loading = false);
      }
    }
  }

  List<Map<String, dynamic>> get _assignedLogs {
    return _logs.where((log) {
      final status = _maintenanceStatus(log);
      return status == 'scheduled' ||
          status == 'ongoing' ||
          status == 'requested';
    }).toList();
  }

  List<Map<String, dynamic>> get _resolvedLogs {
    return _logs
        .where((log) => ['resolved', 'beyond_repair'].contains(_maintenanceStatus(log)))
        .toList();
  }

  String get _fullName {
    final first = widget.user['first_name']?.toString() ?? '';
    final last = widget.user['last_name']?.toString() ?? '';
    final name = '$first $last'.trim();
    return name.isEmpty
        ? widget.user['username']?.toString() ?? 'Technician'
        : name;
  }

  String get _role {
    return widget.user['user_type']?.toString() ?? 'Technician';
  }

  Future<void> _openAssignedMaintenance() async {
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => TechnicianMaintenanceListScreen(
          title: 'Assigned Maintenance',
          logs: _assignedLogs,
          showResolved: false,
          selectedNavIndex: 2,
        ),
      ),
    );
    if (!mounted) return;
    setState(() => _selectedIndex = 0);
    _scrollHomeToTop();
    _loadMaintenance();
  }

  Future<void> _openMaintenanceScanner() async {
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => const TechnicianMaintenanceScanScreen(),
      ),
    );
    if (!mounted) return;
    setState(() => _selectedIndex = 0);
    _scrollHomeToTop();
    _loadMaintenance();
  }

  Future<void> _openRepairStatus() async {
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => TechnicianMaintenanceListScreen(
          title: 'Update Repair Status',
          logs: _assignedLogs,
          showResolved: false,
          selectedNavIndex: 2,
        ),
      ),
    );
    if (!mounted) return;
    setState(() => _selectedIndex = 0);
    _scrollHomeToTop();
    _loadMaintenance();
  }

  Future<void> _openMaintenanceLogs() async {
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => TechnicianMaintenanceListScreen(
          title: 'Maintenance Logs',
          logs: _resolvedLogs,
          showResolved: true,
          selectedNavIndex: 3,
        ),
      ),
    );
    if (!mounted) return;
    setState(() => _selectedIndex = 0);
    _scrollHomeToTop();
    _loadMaintenance();
  }

  void _handleNavigation(int index) {
    if (index == 0) {
      setState(() => _selectedIndex = 0);
      _scrollHomeToTop();
      return;
    }

    setState(() => _selectedIndex = index);

    switch (index) {
      case 1:
        _openMaintenanceScanner();
        break;
      case 2:
        _openAssignedMaintenance();
        break;
      case 3:
        _openMaintenanceLogs();
        break;
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        title: const Text('Technician Mode'),
        backgroundColor: const Color(0xFF3B1F82),
        foregroundColor: Colors.white,
        actions: [
          IconButton(
            onPressed: () => _logout(context),
            icon: const Icon(Icons.logout),
            tooltip: 'Log Out',
          ),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _selectedIndex,
        onDestinationSelected: _handleNavigation,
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
            icon: Icon(Icons.assignment_outlined),
            selectedIcon: Icon(Icons.assignment),
            label: 'Work',
          ),
          NavigationDestination(
            icon: Icon(Icons.history),
            selectedIcon: Icon(Icons.history),
            label: 'History',
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _loadMaintenance,
        child: ListView(
          controller: _scrollController,
          padding: const EdgeInsets.all(18),
          children: [
            Card(
              elevation: 0,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(16),
                side: const BorderSide(color: Color(0xFFE2E8F0)),
              ),
              child: Padding(
                padding: const EdgeInsets.all(18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Signed in as',
                      style: TextStyle(
                        color: Color(0xFF64748B),
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      _fullName,
                      style: const TextStyle(
                        fontSize: 22,
                        fontWeight: FontWeight.w800,
                        color: Color(0xFF1E293B),
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      _role,
                      style: const TextStyle(color: Color(0xFF64748B)),
                    ),
                    const SizedBox(height: 12),
                    const _ModePill(
                      icon: Icons.build_circle_outlined,
                      label: 'Technician Mode',
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 12),
            Card(
              elevation: 0,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(16),
                side: const BorderSide(color: Color(0xFFE2E8F0)),
              ),
              child: const Padding(
                padding: EdgeInsets.all(18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Icon(
                          Icons.build_circle_outlined,
                          color: Color(0xFF3B1F82),
                        ),
                        SizedBox(width: 10),
                        Expanded(
                          child: Text(
                            'Technician Workspace',
                            style: TextStyle(
                              fontWeight: FontWeight.w800,
                              color: Color(0xFF1E293B),
                            ),
                          ),
                        ),
                      ],
                    ),
                    SizedBox(height: 10),
                    Text(
                      'Use this dashboard for assigned maintenance work, asset verification, and repair status updates.',
                      style: TextStyle(color: Color(0xFF64748B)),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 18),
            Card(
              elevation: 0,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(16),
                side: const BorderSide(color: Color(0xFFE2E8F0)),
              ),
              child: Padding(
                padding: const EdgeInsets.all(18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        const Icon(
                          Icons.assignment_turned_in_outlined,
                          color: Color(0xFF3B1F82),
                        ),
                        const SizedBox(width: 10),
                        const Expanded(
                          child: Text(
                            'Maintenance Summary',
                            style: TextStyle(
                              fontWeight: FontWeight.w800,
                              color: Color(0xFF1E293B),
                            ),
                          ),
                        ),
                        if (_loading)
                          const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          ),
                        IconButton(
                          onPressed: _loading ? null : _loadMaintenance,
                          icon: const Icon(Icons.refresh),
                          tooltip: 'Refresh',
                        ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    if (_error.isNotEmpty)
                      Text(
                        _error,
                        style: const TextStyle(color: Color(0xFFB91C1C)),
                      )
                    else
                      Text(
                        '${_assignedLogs.length} assigned, ${_resolvedLogs.length} resolved',
                        style: const TextStyle(
                          color: Color(0xFF64748B),
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 18),
            _HomeActionCard(
              icon: Icons.assignment_outlined,
              title: 'Assigned Maintenance',
              subtitle: 'View scheduled and ongoing repairs assigned to you.',
              onTap: _openAssignedMaintenance,
            ),
            _HomeActionCard(
              icon: Icons.qr_code_scanner,
              title: 'Scan Maintenance Asset',
              subtitle:
                  'Scan an asset QR before starting or updating repair work.',
              onTap: _openMaintenanceScanner,
            ),
            _HomeActionCard(
              icon: Icons.fact_check_outlined,
              title: 'Update Repair Status',
              subtitle:
                  'Mark maintenance work as ongoing, repaired, or reviewed.',
              onTap: _openRepairStatus,
            ),
            _HomeActionCard(
              icon: Icons.history,
              title: 'Maintenance Logs',
              subtitle: 'Review completed work and previous technician notes.',
              onTap: _openMaintenanceLogs,
            ),
          ],
        ),
      ),
    );
  }
}

class TechnicianMaintenanceListScreen extends StatefulWidget {
  const TechnicianMaintenanceListScreen({
    super.key,
    required this.title,
    required this.logs,
    required this.showResolved,
    this.selectedNavIndex = -1,
    this.loadOnOpen = false,
  });

  final String title;
  final List<Map<String, dynamic>> logs;
  final bool showResolved;
  final int selectedNavIndex;
  final bool loadOnOpen;

  @override
  State<TechnicianMaintenanceListScreen> createState() =>
      _TechnicianMaintenanceListScreenState();
}

class _TechnicianMaintenanceListScreenState
    extends State<TechnicianMaintenanceListScreen> {
  final ApiService _api = ApiService();

  late List<Map<String, dynamic>> _logs;
  late int _selectedNavIndex;
  bool _loadingNavigation = false;
  bool _loadingLogs = false;
  String _error = '';

  @override
  void initState() {
    super.initState();
    _logs = List<Map<String, dynamic>>.from(widget.logs);
    _selectedNavIndex = widget.selectedNavIndex;
    if (widget.loadOnOpen) {
      _loadLogs();
    }
  }

  List<Map<String, dynamic>> _assignedMaintenanceLogs(
    List<Map<String, dynamic>> logs,
  ) {
    return logs.where((log) {
      final status = _maintenanceStatus(log);
      return status == 'scheduled' ||
          status == 'ongoing' ||
          status == 'requested';
    }).toList();
  }

  List<Map<String, dynamic>> _resolvedMaintenanceLogs(
    List<Map<String, dynamic>> logs,
  ) {
    return logs
        .where((log) => ['resolved', 'beyond_repair'].contains(_maintenanceStatus(log)))
        .toList();
  }

  Future<List<Map<String, dynamic>>> _loadMaintenanceLogsForNav() async {
    final response = await _api.getMaintenanceLogs();
    final rawLogs = response['maintenance_logs'];

    return rawLogs is List
        ? rawLogs
              .whereType<Map>()
              .map((item) => Map<String, dynamic>.from(item))
              .toList()
        : [];
  }

  Future<void> _loadLogs() async {
    setState(() {
      _loadingLogs = true;
      _error = '';
    });

    try {
      final logs = await _loadMaintenanceLogsForNav();
      final filteredLogs = widget.showResolved
          ? _resolvedMaintenanceLogs(logs)
          : _assignedMaintenanceLogs(logs);

      if (!mounted) return;
      setState(() => _logs = filteredLogs);
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() => _error = error.message);
    } finally {
      if (mounted) {
        setState(() => _loadingLogs = false);
      }
    }
  }

  void _replaceWithMaintenanceList({
    required int selectedIndex,
    required String title,
    required bool showResolved,
  }) {
    Navigator.of(context).pushReplacement(
      MaterialPageRoute(
        builder: (_) => TechnicianMaintenanceListScreen(
          title: title,
          logs: const <Map<String, dynamic>>[],
          showResolved: showResolved,
          selectedNavIndex: selectedIndex,
          loadOnOpen: true,
        ),
      ),
    );
  }

  void _handleTechnicianNavigation(int index) {
    if (index == _selectedNavIndex) return;

    switch (index) {
      case 0:
        Navigator.of(context).pop();
        break;
      case 1:
        Navigator.of(context).pushReplacement(
          MaterialPageRoute(
            builder: (_) => const TechnicianMaintenanceScanScreen(),
          ),
        );
        break;
      case 2:
        setState(() => _selectedNavIndex = 2);
        _replaceWithMaintenanceList(
          selectedIndex: 2,
          title: 'Assigned Maintenance',
          showResolved: false,
        );
        break;
      case 3:
        setState(() => _selectedNavIndex = 3);
        _replaceWithMaintenanceList(
          selectedIndex: 3,
          title: 'Maintenance Logs',
          showResolved: true,
        );
        break;
    }
  }

  void _replaceLog(Map<String, dynamic> updatedLog) {
    final id = _intValue(updatedLog['maintenance_log_id']);
    setState(() {
      _logs = _logs
          .map(
            (log) => _intValue(log['maintenance_log_id']) == id
                ? {...log, ...updatedLog}
                : log,
          )
          .where((log) {
            final status = _maintenanceStatus(log);
            return widget.showResolved
                ? ['resolved', 'beyond_repair'].contains(status)
                : status == 'scheduled' ||
                      status == 'ongoing' ||
                      status == 'requested';
          })
          .toList();
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        title: Text(widget.title),
        backgroundColor: const Color(0xFF3B1F82),
        foregroundColor: Colors.white,
      ),
      bottomNavigationBar: widget.selectedNavIndex >= 0
          ? NavigationBar(
              selectedIndex: _selectedNavIndex,
              onDestinationSelected: _loadingNavigation
                  ? null
                  : _handleTechnicianNavigation,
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
                  icon: Icon(Icons.assignment_outlined),
                  selectedIcon: Icon(Icons.assignment),
                  label: 'Work',
                ),
                NavigationDestination(
                  icon: Icon(Icons.history),
                  selectedIcon: Icon(Icons.history),
                  label: 'History',
                ),
              ],
            )
          : null,
      body: ListView(
        padding: const EdgeInsets.all(18),
        children: [
          if (_loadingLogs)
            const Center(
              child: Padding(
                padding: EdgeInsets.all(28),
                child: CircularProgressIndicator(),
              ),
            )
          else if (_error.isNotEmpty)
            _MessageBox(message: _error, danger: true)
          else if (_logs.isEmpty)
            _MessageBox(
              message: widget.showResolved
                  ? 'No resolved maintenance logs yet.'
                  : 'No assigned maintenance work found.',
            )
          else
            ..._logs.map(
              (log) => _MaintenanceLogCard(
                log: log,
                showActions: !widget.showResolved,
                onChanged: _replaceLog,
              ),
            ),
        ],
      ),
    );
  }
}

class TechnicianMaintenanceScanScreen extends StatefulWidget {
  const TechnicianMaintenanceScanScreen({super.key});

  @override
  State<TechnicianMaintenanceScanScreen> createState() =>
      _TechnicianMaintenanceScanScreenState();
}

class _TechnicianMaintenanceScanScreenState
    extends State<TechnicianMaintenanceScanScreen> {
  final ApiService _api = ApiService();
  final MobileScannerController _scannerController = MobileScannerController();
  final TextEditingController _qrController = TextEditingController();
  final ScrollController _scrollController = ScrollController();
  final GlobalKey _resultKey = GlobalKey();

  bool _scannerOpen = false;
  bool _scannerPaused = false;
  bool _cameraBusy = false;
  bool _verifying = false;
  bool _loadingNavigation = false;
  String _message = '';
  bool _messageDanger = false;
  _ScanResult? _scanResult;
  Map<String, dynamic>? _match;
  Map<String, dynamic>? _assetDetails;
  Map<String, dynamic>? _maintenanceCandidate;
  String _scanMode = 'details';

  @override
  void dispose() {
    _scannerController.dispose();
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

  List<Map<String, dynamic>> _assignedMaintenanceLogs(
    List<Map<String, dynamic>> logs,
  ) {
    return logs.where((log) {
      final status = _maintenanceStatus(log);
      return status == 'scheduled' ||
          status == 'ongoing' ||
          status == 'requested';
    }).toList();
  }

  List<Map<String, dynamic>> _resolvedMaintenanceLogs(
    List<Map<String, dynamic>> logs,
  ) {
    return logs
        .where((log) => ['resolved', 'beyond_repair'].contains(_maintenanceStatus(log)))
        .toList();
  }

  Future<List<Map<String, dynamic>>> _loadMaintenanceLogsForNav() async {
    final response = await _api.getMaintenanceLogs();
    final rawLogs = response['maintenance_logs'];

    return rawLogs is List
        ? rawLogs
              .whereType<Map>()
              .map((item) => Map<String, dynamic>.from(item))
              .toList()
        : [];
  }

  void _openMaintenanceListFromNav({
    required String title,
    required bool showResolved,
  }) {
    Navigator.of(context).pushReplacement(
      MaterialPageRoute(
        builder: (_) => TechnicianMaintenanceListScreen(
          title: title,
          logs: const <Map<String, dynamic>>[],
          showResolved: showResolved,
          selectedNavIndex: showResolved ? 3 : 2,
          loadOnOpen: true,
        ),
      ),
    );
  }

  void _handleTechnicianNavigation(int index) {
    switch (index) {
      case 0:
        Navigator.of(context).pop();
        break;
      case 1:
        break;
      case 2:
        _openMaintenanceListFromNav(
          title: 'Assigned Maintenance',
          showResolved: false,
        );
        break;
      case 3:
        _openMaintenanceListFromNav(
          title: 'Maintenance Logs',
          showResolved: true,
        );
        break;
    }
  }

  Future<void> _openScanner() async {
    if (_cameraBusy) return;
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
    });

    try {
      final response = _scanMode == 'details'
          ? await _api.previewMaintenanceAssetScan(qrCode: qrValue)
          : await _api.verifyMaintenanceAssetScan(qrCode: qrValue);
      if (!mounted) return;
      setState(() {
        final responseAsset = response['asset'];
        final assetMap = responseAsset is Map
            ? Map<String, dynamic>.from(responseAsset)
            : null;
        final canCreateMaintenance =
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
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() {
        _match = null;
        _assetDetails = null;
        _maintenanceCandidate = null;
        _message = error.message;
        _messageDanger = true;
        _scanResult = _ScanResult.danger(
          title: 'Scan Failed',
          message: error.message,
        );
      });
    } finally {
      if (mounted) {
        setState(() => _verifying = false);
      }
    }
  }

  Future<void> _startMatchedWork() async {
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
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() {
        _message = error.message;
        _messageDanger = true;
        _scanResult = _ScanResult.danger(
          title: 'Unable to Start',
          message: error.message,
        );
      });
    } finally {
      if (mounted) {
        setState(() => _verifying = false);
      }
    }
  }

  Future<void> _createMaintenanceFromScan(String maintenanceType) async {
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
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() {
        _message = error.message;
        _messageDanger = true;
        _scanResult = _ScanResult.danger(
          title: 'Unable to Start',
          message: error.message,
        );
      });
    } finally {
      if (mounted) {
        setState(() => _verifying = false);
      }
    }
  }

  Future<void> _resolveMatchedWork() async {
    final log = _match?['maintenance_log'];
    if (log is! Map) return;

    final updated = await Navigator.of(context).push<Map<String, dynamic>>(
      MaterialPageRoute(
        builder: (_) =>
            ResolveMaintenanceScreen(log: Map<String, dynamic>.from(log)),
      ),
    );

    if (updated == null || !mounted) return;
    setState(() {
      _message = 'Maintenance marked as resolved.';
      _messageDanger = false;
      _scanResult = _ScanResult.success(
        title: 'Maintenance Resolved',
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

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        title: const Text('Technician Scanner'),
        backgroundColor: const Color(0xFF3B1F82),
        foregroundColor: Colors.white,
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: 1,
        onDestinationSelected: _loadingNavigation
            ? null
            : _handleTechnicianNavigation,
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
            icon: Icon(Icons.assignment_outlined),
            selectedIcon: Icon(Icons.assignment),
            label: 'Work',
          ),
          NavigationDestination(
            icon: Icon(Icons.history),
            selectedIcon: Icon(Icons.history),
            label: 'History',
          ),
        ],
      ),
      body: ListView(
        controller: _scrollController,
        padding: const EdgeInsets.all(18),
        children: [
          SegmentedButton<String>(
            segments: const [
              ButtonSegment(
                value: 'details',
                icon: Icon(Icons.info_outline),
                label: Text('Details'),
              ),
              ButtonSegment(
                value: 'maintenance',
                icon: Icon(Icons.build_circle_outlined),
                label: Text('Maintenance'),
              ),
            ],
            selected: {_scanMode},
            onSelectionChanged: (selection) {
              setState(() {
                _scanMode = selection.first;
                _message = '';
                _messageDanger = false;
                _scanResult = null;
                _match = null;
                _assetDetails = null;
                _maintenanceCandidate = null;
              });
            },
          ),
          const SizedBox(height: 16),
          Card(
            color: const Color(0xFF173A66),
            elevation: 0,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(16),
            ),
            child: Padding(
              padding: const EdgeInsets.all(18),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Phone Camera Scanner',
                          style: TextStyle(
                            color: Colors.white,
                            fontSize: 18,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        const SizedBox(height: 6),
                        Text(
                          showingDetails
                              ? 'Scan any asset QR to inspect details.'
                              : 'Scan a covered asset QR to start or resolve work.',
                          style: const TextStyle(color: Color(0xFFE2E8F0)),
                        ),
                      ],
                    ),
                  ),
                  FilledButton.icon(
                    onPressed: _openScanner,
                    icon: const Icon(Icons.camera_alt),
                    label: const Text('Open'),
                  ),
                ],
              ),
            ),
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
                                _scannerPaused ? Icons.play_arrow : Icons.pause,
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
                            label: const Text('Repair'),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: OutlinedButton.icon(
                            onPressed: _verifying
                                ? null
                                : () => _createMaintenanceFromScan('checkup'),
                            icon: const Icon(Icons.fact_check_outlined),
                            label: const Text('Checkup'),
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
            _MaintenanceLogCard(
              log: Map<String, dynamic>.from(log),
              showActions: false,
              onChanged: (_) {},
            ),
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
                label: const Text('Start Maintenance'),
              ),
            if (_match?['can_resolve'] == true)
              FilledButton.icon(
                onPressed: _verifying ? null : _resolveMatchedWork,
                icon: const Icon(Icons.check_circle),
                label: const Text('Resolve Maintenance'),
              ),
          ],
        ],
      ),
    );
  }
}

class _MaintenanceLogCard extends StatelessWidget {
  const _MaintenanceLogCard({
    required this.log,
    required this.showActions,
    required this.onChanged,
  });

  final Map<String, dynamic> log;
  final bool showActions;
  final ValueChanged<Map<String, dynamic>> onChanged;

  Future<void> _start(BuildContext context) async {
    final logId = _intValue(log['maintenance_log_id']);
    if (logId <= 0) return;

    try {
      await ApiService().updateMaintenanceStatus(
        maintenanceLogId: logId,
        status: 'ongoing',
      );
      onChanged({...log, 'maintenance_status': 'ongoing'});
      if (!context.mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Maintenance started.')));
    } on ApiException catch (error) {
      if (!context.mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(error.message)));
    }
  }

  Future<void> _resolve(BuildContext context) async {
    final updated = await Navigator.of(context).push<Map<String, dynamic>>(
      MaterialPageRoute(builder: (_) => ResolveMaintenanceScreen(log: log)),
    );

    if (updated != null) {
      onChanged(updated);
    }
  }

  @override
  Widget build(BuildContext context) {
    final status = _maintenanceStatus(log);
    final title =
        log['asset_name']?.toString() ??
        log['property_number']?.toString() ??
        'Maintenance Asset';
    final propertyNumber = log['property_number']?.toString() ?? '-';
    final fault = log['fault_type']?.toString() ?? 'Maintenance';
    final scheduledDate = log['maintenance_date']?.toString() ?? '-';
    final canStart =
        showActions && (status == 'scheduled' || status == 'requested');
    final canResolve = showActions && status == 'ongoing';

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
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: Text(
                    title,
                    style: const TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.w800,
                      color: Color(0xFF1E293B),
                    ),
                  ),
                ),
                _StatusPill(status: _maintenanceStatusLabel(status)),
              ],
            ),
            const SizedBox(height: 8),
            Text(
              propertyNumber,
              style: const TextStyle(
                color: Color(0xFF475569),
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 10),
            _PreviewLine(label: 'Fault', value: fault),
            _PreviewLine(label: 'Date', value: scheduledDate),
            _PreviewLine(
              label: 'Technician',
              value: log['technician_name']?.toString() ?? '-',
            ),
            if ((log['work_done']?.toString() ?? '').trim().isNotEmpty)
              _PreviewLine(
                label: 'Work Done',
                value: log['work_done'].toString(),
              ),
            if ((log['remarks']?.toString() ?? '').trim().isNotEmpty)
              _PreviewLine(label: 'Remarks', value: log['remarks'].toString()),
            if (canStart || canResolve) ...[
              const SizedBox(height: 12),
              if (canStart)
                SizedBox(
                  width: double.infinity,
                  child: FilledButton.icon(
                    onPressed: () => _start(context),
                    icon: const Icon(Icons.play_arrow),
                    label: const Text('Start Maintenance'),
                  ),
                ),
              if (canResolve)
                SizedBox(
                  width: double.infinity,
                  child: FilledButton.icon(
                    onPressed: () => _resolve(context),
                    icon: const Icon(Icons.check_circle),
                    label: const Text('Resolve Maintenance'),
                  ),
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
                        errorBuilder: (_, __, ___) => const _AssetImageFallback(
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
            _PreviewLine(
              label: 'QR Code',
              value: asset['qr_code_string']?.toString() ?? '-',
            ),
            _PreviewLine(
              label: 'Serial No.',
              value: asset['serial_number']?.toString() ?? '-',
            ),
            _PreviewLine(
              label: 'Condition',
              value: asset['condition_label']?.toString() ?? '-',
            ),
            _PreviewLine(
              label: 'Category',
              value:
                  asset['category_name']?.toString() ??
                  asset['classification_name']?.toString() ??
                  '-',
            ),
            _PreviewLine(
              label: 'Office',
              value: asset['office_name']?.toString() ?? '-',
            ),
            _PreviewLine(
              label: 'Location',
              value: asset['location_name']?.toString() ?? '-',
            ),
            _PreviewLine(
              label: 'Current Holder',
              value: asset['current_holder_name']?.toString() ?? '-',
            ),
            _PreviewLine(
              label: 'Reference',
              value: asset['current_reference_number']?.toString() ?? '-',
            ),
            _PreviewLine(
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

class ResolveMaintenanceScreen extends StatefulWidget {
  const ResolveMaintenanceScreen({super.key, required this.log});

  final Map<String, dynamic> log;

  @override
  State<ResolveMaintenanceScreen> createState() =>
      _ResolveMaintenanceScreenState();
}

class _ResolveMaintenanceScreenState extends State<ResolveMaintenanceScreen> {
  final ApiService _api = ApiService();
  final TextEditingController _workDoneController = TextEditingController();
  final TextEditingController _costController = TextEditingController();
  final TextEditingController _followUpController = TextEditingController();
  final TextEditingController _remarksController = TextEditingController();

  bool _saving = false;
  String _dateResolved = _todayDateString();
  String _maintenanceOutcome = 'resolved';
  String _error = '';

  @override
  void dispose() {
    _workDoneController.dispose();
    _costController.dispose();
    _followUpController.dispose();
    _remarksController.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final workDone = _workDoneController.text.trim();
    if (workDone.isEmpty) {
      setState(() => _error = 'Work done is required.');
      return;
    }

    setState(() {
      _saving = true;
      _error = '';
    });

    try {
      await _api.resolveMaintenanceLog(
        maintenanceLogId: _intValue(widget.log['maintenance_log_id']),
        workDone: workDone,
        dateResolved: _dateResolved,
        repairCost: double.tryParse(_costController.text.trim()) ?? 0,
        maintenanceStatus: _maintenanceOutcome,
        followUpMaintenanceDate: _followUpController.text.trim(),
        remarks: _remarksController.text.trim(),
      );

      if (!mounted) return;
      Navigator.of(context).pop({
        ...widget.log,
        'maintenance_status': _maintenanceOutcome,
        'work_done': workDone,
        'resolved_at': _dateResolved,
        'repair_cost': double.tryParse(_costController.text.trim()) ?? 0,
        'follow_up_maintenance_date': _followUpController.text.trim(),
        'remarks': _remarksController.text.trim(),
      });
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() => _error = error.message);
    } finally {
      if (mounted) {
        setState(() => _saving = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        title: const Text('Resolve Maintenance'),
        backgroundColor: const Color(0xFF3B1F82),
        foregroundColor: Colors.white,
      ),
      body: ListView(
        padding: const EdgeInsets.all(18),
        children: [
          _MaintenanceLogCard(
            log: widget.log,
            showActions: false,
            onChanged: (_) {},
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _workDoneController,
            minLines: 3,
            maxLines: 5,
            decoration: const InputDecoration(
              labelText: 'Work Done',
              alignLabelWithHint: true,
            ),
          ),
          const SizedBox(height: 12),
          DropdownButtonFormField<String>(
            value: _maintenanceOutcome,
            decoration: const InputDecoration(
              labelText: 'Repair Outcome',
              prefixIcon: Icon(Icons.task_alt),
            ),
            items: const [
              DropdownMenuItem(value: 'resolved', child: Text('Resolved')),
              DropdownMenuItem(
                value: 'beyond_repair',
                child: Text('Beyond Repair'),
              ),
            ],
            onChanged: _saving
                ? null
                : (value) {
                    if (value == null) return;
                    setState(() => _maintenanceOutcome = value);
                  },
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _costController,
            keyboardType: TextInputType.number,
            decoration: const InputDecoration(
              labelText: 'Repair Cost',
              prefixIcon: Icon(Icons.payments_outlined),
            ),
          ),
          const SizedBox(height: 12),
          ListTile(
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(12),
              side: const BorderSide(color: Color(0xFFCBD5E1)),
            ),
            tileColor: Colors.white,
            leading: const Icon(Icons.event_available),
            title: const Text('Date Resolved'),
            subtitle: Text(_dateResolved),
            trailing: const Icon(Icons.edit_calendar),
            onTap: () async {
              final picked = await showDatePicker(
                context: context,
                initialDate: DateTime.tryParse(_dateResolved) ?? DateTime.now(),
                firstDate: DateTime(2020),
                lastDate: DateTime.now().add(const Duration(days: 365)),
              );
              if (picked == null || !mounted) return;
              setState(() => _dateResolved = _dateString(picked));
            },
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _followUpController,
            decoration: const InputDecoration(
              labelText: 'Follow-up Date',
              helperText: 'Optional YYYY-MM-DD',
              prefixIcon: Icon(Icons.event_repeat),
            ),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _remarksController,
            minLines: 2,
            maxLines: 4,
            decoration: const InputDecoration(
              labelText: 'Remarks',
              alignLabelWithHint: true,
            ),
          ),
          if (_error.isNotEmpty) ...[
            const SizedBox(height: 14),
            _MessageBox(message: _error, danger: true),
          ],
          const SizedBox(height: 18),
          FilledButton.icon(
            onPressed: _saving ? null : _save,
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
            label: Text(_saving ? 'Saving...' : 'Mark Resolved'),
          ),
        ],
      ),
    );
  }
}

class AssetScannerScreen extends StatefulWidget {
  const AssetScannerScreen({
    super.key,
    required this.session,
    this.selectedNavIndex = -1,
    this.helperToken,
    this.helperName,
  });

  final Map<String, dynamic> session;
  final int selectedNavIndex;
  final String? helperToken;
  final String? helperName;

  @override
  State<AssetScannerScreen> createState() => _AssetScannerScreenState();
}

class _AssetScannerScreenState extends State<AssetScannerScreen> {
  final ApiService _api = ApiService();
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
      case 1:
        Navigator.of(context).pushReplacement(
          MaterialPageRoute(
            builder: (_) => JoinSessionScreen(
              currentSession: widget.session,
              selectedNavIndex: 1,
            ),
          ),
        );
        break;
      case 2:
        break;
      case 3:
        Navigator.of(context).pushReplacement(
          MaterialPageRoute(
            builder: (_) =>
                RecentScansScreen(session: widget.session, selectedNavIndex: 3),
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
    final qrValue = (rawValue ?? _qrController.text).trim();
    if (qrValue.isEmpty) {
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
    setState(() {
      _previewing = true;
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
          title: 'Preview Failed',
          message: error.message,
        );
      });
    } finally {
      if (mounted) {
        setState(() => _previewing = false);
      }
    }
  }

  Future<void> _saveScan() async {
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
    setState(() {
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
    final sessionName =
        widget.session['session_name']?.toString() ?? 'Inventory Session';
    final scope =
        widget.session['scope_label']?.toString() ??
        widget.session['scope_value']?.toString() ??
        '-';

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        title: Text(_isHelper ? 'Helper Scan' : 'Scan Asset'),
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
                  Text(
                    sessionName,
                    style: const TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w800,
                      color: Color(0xFF1E293B),
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(scope, style: const TextStyle(color: Color(0xFF64748B))),
                  if (_isHelper) ...[
                    const SizedBox(height: 8),
                    _ModePill(
                      icon: Icons.badge_outlined,
                      label: 'Helper: ${widget.helperName ?? 'Helper'} - ${widget.session['helper_office_name'] ?? 'Assigned office'}',
                    ),
                  ],
                ],
              ),
            ),
          ),
          const SizedBox(height: 14),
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
              onScanNext: () {
                setState(() {
                  _lastSavedScan = null;
                  _message = '';
                  _messageDanger = false;
                  _scanResult = null;
                  _scannerOpen = true;
                });
              },
              onViewRecent: () {
                Navigator.of(context).pushReplacement(
                  MaterialPageRoute(
                    builder: (_) => RecentScansScreen(
                      session: widget.session,
                      selectedNavIndex: 3,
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
          else
            _ScannerClosedCard(
              onOpen: () {
                _openScanner();
              },
            ),
          const SizedBox(height: 14),
          TextField(
            controller: _qrController,
            textInputAction: TextInputAction.done,
            onSubmitted: (_) {
              if (!_previewing) {
                _previewAsset();
              }
            },
            decoration: InputDecoration(
              labelText: 'QR Code / Property Number',
              prefixIcon: const Icon(Icons.qr_code),
              suffixIcon: IconButton(
                onPressed: _previewing ? null : () => _previewAsset(),
                icon: _previewing
                    ? const SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      )
                    : const Icon(Icons.search),
                tooltip: 'Preview',
              ),
            ),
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
            TextField(
              controller: _locationController,
              readOnly: _isHelper,
              decoration: const InputDecoration(
                labelText: 'Scanned Location',
                prefixIcon: Icon(Icons.location_on_outlined),
              ),
            ),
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
              onPressed: _saving ? null : _saveScan,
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
        ],
      ),
    );
  }
}

class _ScannerClosedCard extends StatelessWidget {
  const _ScannerClosedCard({
    required this.onOpen,
    this.title = 'Phone Camera Scanner',
    this.subtitle = 'Open the camera or enter the QR value manually.',
    this.buttonLabel = 'Open',
  });

  final VoidCallback onOpen;
  final String title;
  final String subtitle;
  final String buttonLabel;

  @override
  Widget build(BuildContext context) {
    return Card(
      elevation: 0,
      color: const Color(0xFF1E3A5F),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 18,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    subtitle,
                    style: const TextStyle(color: Color(0xFFDDEBFF)),
                  ),
                ],
              ),
            ),
            FilledButton.icon(
              onPressed: onOpen,
              icon: const Icon(Icons.photo_camera),
              label: Text(buttonLabel),
            ),
          ],
        ),
      ),
    );
  }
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
    return Card(
      elevation: 0,
      color: const Color(0xFFF0FDF4),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: Color(0xFF86EFAC)),
      ),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                const Icon(Icons.check_circle, color: Color(0xFF16A34A)),
                const SizedBox(width: 8),
                const Expanded(
                  child: Text(
                    'Scan Saved',
                    style: TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w800,
                      color: Color(0xFF14532D),
                    ),
                  ),
                ),
                _StatusPill(
                  status: scan['scan_status_label']?.toString() ?? 'Saved',
                ),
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
            Row(
              children: [
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: onViewRecent,
                    icon: const Icon(Icons.list_alt),
                    label: const Text('Recent'),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: FilledButton.icon(
                    onPressed: onScanNext,
                    icon: const Icon(Icons.qr_code_scanner),
                    label: const Text('Scan Next'),
                  ),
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
    required this.session,
    this.selectedNavIndex = -1,
    this.helperToken,
    this.helperName,
  });

  final Map<String, dynamic> session;
  final int selectedNavIndex;
  final String? helperToken;
  final String? helperName;

  @override
  State<RecentScansScreen> createState() => _RecentScansScreenState();
}

class _RecentScansScreenState extends State<RecentScansScreen> {
  final ApiService _api = ApiService();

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

    try {
      final sessionId = _intValue(widget.session['inventory_count_session_id']);
      final response = await _api.getInventoryCounts(
        sessionId: sessionId,
        helperToken: widget.helperToken,
      );
      final rawRecords = response['records'];
      final pendingQueue = await OfflineScanQueue.load();

      if (!mounted) return;
      setState(() {
        _records = rawRecords is List
            ? rawRecords
                  .whereType<Map>()
                  .map((item) => Map<String, dynamic>.from(item))
                  .toList()
            : [];
        _pendingRecords = pendingQueue
            .where((item) => _intValue(item['session_id']) == sessionId)
            .map(
              (item) => {
                ...item,
                'scan_status_label': item['sync_status'] == 'failed_validation' ? 'Failed validation: ${item['sync_error'] ?? 'Review required'}' : 'Pending sync',
                'scanned_at': item['queued_at'],
                'qr_code_string': item['qr_code'],
                'scanned_by_name': item['scanned_by_name'],
              },
            )
            .toList();
      });
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() => _error = error.message);
    } finally {
      if (mounted) {
        setState(() => _loading = false);
      }
    }
  }

  void _handleClerkNavigation(int index) {
    switch (index) {
      case 0:
        Navigator.of(context).pop();
        break;
      case 1:
        Navigator.of(context).pushReplacement(
          MaterialPageRoute(
            builder: (_) => JoinSessionScreen(
              currentSession: widget.session,
              selectedNavIndex: 1,
            ),
          ),
        );
        break;
      case 2:
        Navigator.of(context).pushReplacement(
          MaterialPageRoute(
            builder: (_) => AssetScannerScreen(
              session: widget.session,
              selectedNavIndex: 2,
              helperToken: widget.helperToken,
              helperName: widget.helperName,
            ),
          ),
        );
        break;
      case 3:
        break;
    }
  }

  @override
  Widget build(BuildContext context) {
    final sessionName =
        widget.session['session_name']?.toString() ?? 'Inventory Session';

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        title: Text(
          (widget.helperToken ?? '').isNotEmpty
              ? 'Helper Recent Scans'
              : 'Recent Scans',
        ),
        backgroundColor: const Color(0xFF3B1F82),
        foregroundColor: Colors.white,
        actions: [
          IconButton(
            onPressed: _loading ? null : _loadScans,
            icon: const Icon(Icons.refresh),
            tooltip: 'Refresh',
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
          padding: const EdgeInsets.all(18),
          children: [
            Text(
              sessionName,
              style: const TextStyle(
                fontSize: 20,
                fontWeight: FontWeight.w800,
                color: Color(0xFF1E293B),
              ),
            ),
            const SizedBox(height: 6),
            Text(
              '${_records.length} synced, ${_pendingRecords.length} pending',
              style: const TextStyle(color: Color(0xFF64748B)),
            ),
            if (_error.isNotEmpty) ...[
              const SizedBox(height: 14),
              _MessageBox(message: _error, danger: true),
            ],
            const SizedBox(height: 16),
            if (_loading)
              const Center(
                child: Padding(
                  padding: EdgeInsets.all(28),
                  child: CircularProgressIndicator(),
                ),
              )
            else if (_records.isEmpty && _pendingRecords.isEmpty)
              const _MessageBox(
                message: 'No scans yet. Scan an asset to start the feed.',
              )
            else ...[
              ..._pendingRecords.map(
                (record) => _RecentScanCard(record: record),
              ),
              ..._records.map((record) => _RecentScanCard(record: record)),
            ],
          ],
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
    final status = record['scan_status_label']?.toString() ?? 'Scanned';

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
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: Text(
                    title,
                    style: const TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.w800,
                      color: Color(0xFF1E293B),
                    ),
                  ),
                ),
                _StatusPill(status: status),
              ],
            ),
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

class JoinSessionScreen extends StatefulWidget {
  const JoinSessionScreen({
    super.key,
    this.currentSession,
    this.selectedNavIndex = 1,
  });

  final Map<String, dynamic>? currentSession;
  final int selectedNavIndex;

  @override
  State<JoinSessionScreen> createState() => _JoinSessionScreenState();
}

class _JoinSessionScreenState extends State<JoinSessionScreen> {
  final ApiService _api = ApiService();

  bool _loading = true;
  int? _joiningSessionId;
  String _error = '';
  List<Map<String, dynamic>> _sessions = [];
  int? _joinedSessionId;
  Map<String, dynamic>? _currentSession;

  @override
  void initState() {
    super.initState();
    _currentSession = widget.currentSession;
    _loadSessions();
  }

  Future<void> _loadSessions() async {
    setState(() {
      _loading = true;
      _error = '';
    });

    try {
      final response = await _api.getInventorySessions();
      final rawSessions = response['sessions'];

      if (!mounted) return;
      setState(() {
        _sessions = rawSessions is List
            ? rawSessions
                  .whereType<Map>()
                  .map((item) => Map<String, dynamic>.from(item))
                  .toList()
            : [];
        _joinedSessionId = _intValue(response['joined_session_id']);
      });
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() => _error = error.message);
    } finally {
      if (mounted) {
        setState(() => _loading = false);
      }
    }
  }

  Future<void> _joinSession(Map<String, dynamic> session) async {
    final sessionId = _intValue(session['inventory_count_session_id']);
    if (sessionId <= 0) return;

    setState(() {
      _joiningSessionId = sessionId;
      _error = '';
    });

    try {
      final response = await _api.joinSession(sessionId);
      final joined = response['joined_session'];

      if (!mounted) return;
      Navigator.of(
        context,
      ).pop(joined is Map ? Map<String, dynamic>.from(joined) : session);
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() => _error = error.message);
    } finally {
      if (mounted) {
        setState(() => _joiningSessionId = null);
      }
    }
  }

  Map<String, dynamic>? get _activeSession {
    if (_currentSession != null) return _currentSession;

    for (final session in _sessions) {
      if (_intValue(session['inventory_count_session_id']) ==
          _joinedSessionId) {
        return session;
      }
    }

    return null;
  }

  void _handleClerkNavigation(int index) {
    switch (index) {
      case 0:
        Navigator.of(context).pop();
        break;
      case 1:
        break;
      case 2:
        final session = _activeSession;
        if (session == null) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('Join a session before scanning.')),
          );
          return;
        }

        Navigator.of(context).pushReplacement(
          MaterialPageRoute(
            builder: (_) =>
                AssetScannerScreen(session: session, selectedNavIndex: 2),
          ),
        );
        break;
      case 3:
        final session = _activeSession;
        if (session == null) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text('Join a session before viewing scans.'),
            ),
          );
          return;
        }

        Navigator.of(context).pushReplacement(
          MaterialPageRoute(
            builder: (_) =>
                RecentScansScreen(session: session, selectedNavIndex: 3),
          ),
        );
        break;
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        title: const Text('Join Session'),
        backgroundColor: const Color(0xFF3B1F82),
        foregroundColor: Colors.white,
        actions: [
          IconButton(
            onPressed: _loading ? null : _loadSessions,
            icon: const Icon(Icons.refresh),
            tooltip: 'Refresh',
          ),
        ],
      ),
      bottomNavigationBar: _clerkNavigationBar(
        selectedIndex: widget.selectedNavIndex,
        onDestinationSelected: _handleClerkNavigation,
      ),
      body: RefreshIndicator(
        onRefresh: _loadSessions,
        child: ListView(
          padding: const EdgeInsets.all(18),
          children: [
            const Text(
              'Assigned Sessions',
              style: TextStyle(
                fontSize: 22,
                fontWeight: FontWeight.w800,
                color: Color(0xFF1E293B),
              ),
            ),
            const SizedBox(height: 6),
            const Text(
              'Choose a planned or ongoing inventory session before scanning.',
              style: TextStyle(color: Color(0xFF64748B)),
            ),
            if (_error.isNotEmpty) ...[
              const SizedBox(height: 14),
              _MessageBox(message: _error, danger: true),
            ],
            const SizedBox(height: 16),
            if (_loading)
              const Center(
                child: Padding(
                  padding: EdgeInsets.all(28),
                  child: CircularProgressIndicator(),
                ),
              )
            else if (_sessions.isEmpty)
              const _MessageBox(
                message:
                    'No assigned sessions found. Ask the custodian to assign you to a session.',
              )
            else
              ..._sessions.map(
                (session) => _SessionCard(
                  session: session,
                  joined:
                      _intValue(session['inventory_count_session_id']) ==
                      _joinedSessionId,
                  joining:
                      _joiningSessionId ==
                      _intValue(session['inventory_count_session_id']),
                  onJoin: () => _joinSession(session),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _SessionCard extends StatelessWidget {
  const _SessionCard({
    required this.session,
    required this.joined,
    required this.joining,
    required this.onJoin,
  });

  final Map<String, dynamic> session;
  final bool joined;
  final bool joining;
  final VoidCallback onJoin;

  @override
  Widget build(BuildContext context) {
    final status = session['status_label']?.toString() ?? 'Planned';
    final sessionName =
        session['session_name']?.toString() ?? 'Inventory Session';
    final scope =
        session['scope_label']?.toString() ??
        session['scope_value']?.toString() ??
        '-';
    final percent = _doubleValue(session['completion_percent']);
    final counted = _intValue(session['unique_scanned_assets']);
    final target = _intValue(session['target_assets']);
    final canJoin =
        _intValue(session['status_id']) == 12 ||
        _intValue(session['status_id']) == 13;

    return Card(
      elevation: 0,
      margin: const EdgeInsets.only(bottom: 12),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: BorderSide(
          color: joined ? const Color(0xFF8B5CF6) : const Color(0xFFE2E8F0),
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
                    sessionName,
                    style: const TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.w800,
                      color: Color(0xFF1E293B),
                    ),
                  ),
                ),
                _StatusPill(status: joined ? 'Joined' : status),
              ],
            ),
            const SizedBox(height: 8),
            Text(scope, style: const TextStyle(color: Color(0xFF64748B))),
            const SizedBox(height: 12),
            ClipRRect(
              borderRadius: BorderRadius.circular(999),
              child: LinearProgressIndicator(
                minHeight: 8,
                value: percent / 100,
                backgroundColor: const Color(0xFFE2E8F0),
              ),
            ),
            const SizedBox(height: 8),
            Text(
              '$counted/$target counted (${percent.toStringAsFixed(1)}%)',
              style: const TextStyle(
                color: Color(0xFF475569),
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 14),
            SizedBox(
              width: double.infinity,
              child: FilledButton.icon(
                onPressed: canJoin && !joining ? onJoin : null,
                icon: joining
                    ? const SizedBox(
                        width: 18,
                        height: 18,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: Colors.white,
                        ),
                      )
                    : Icon(joined ? Icons.check_circle : Icons.login),
                label: Text(
                  joining
                      ? 'Joining...'
                      : joined
                      ? 'Use This Session'
                      : 'Join Session',
                ),
              ),
            ),
          ],
        ),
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
        normalized == 'saved';
    final isWarning =
        normalized.contains('duplicate') ||
        normalized.contains('mismatch') ||
        normalized.contains('unregistered');
    final Color background = isGood
        ? const Color(0xFFDCFCE7)
        : isWarning
        ? const Color(0xFFFEF3C7)
        : const Color(0xFFDBEAFE);
    final Color foreground = isGood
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

class _InspectorStatPill extends StatelessWidget {
  const _InspectorStatPill({required this.label, required this.value});

  final String label;
  final int value;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: _appTint,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        '$label $value',
        style: const TextStyle(color: _appPrimary, fontWeight: FontWeight.w800),
      ),
    );
  }
}

class _InspectorAssignmentCard extends StatelessWidget {
  const _InspectorAssignmentCard({
    required this.assignment,
    required this.onInspect,
  });

  final Map<String, dynamic> assignment;
  final VoidCallback onInspect;

  @override
  Widget build(BuildContext context) {
    final status = assignment['status']?.toString() ?? 'Assigned';
    final reason = assignment['reason_for_inspection']?.toString().trim() ?? '';
    return Card(
      elevation: 0,
      margin: const EdgeInsets.only(bottom: 12),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: _appBorder),
      ),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const CircleAvatar(
                  backgroundColor: _appTint,
                  foregroundColor: _appPrimary,
                  child: Icon(Icons.verified_user_outlined),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        assignment['asset_name']?.toString() ?? 'Unnamed Asset',
                        style: const TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w900,
                          color: Color(0xFF0F172A),
                        ),
                      ),
                      const SizedBox(height: 3),
                      Text(
                        [
                              assignment['property_number']?.toString(),
                              assignment['current_location']?.toString(),
                            ]
                            .whereType<String>()
                            .where((value) => value.isNotEmpty)
                            .join(' - '),
                        style: const TextStyle(color: _appMutedText),
                      ),
                    ],
                  ),
                ),
                _StatusPill(status: status),
              ],
            ),
            const SizedBox(height: 12),
            if (reason.isNotEmpty) ...[
              _PreviewLine(label: 'Reason', value: reason),
              const SizedBox(height: 4),
            ],
            Wrap(
              spacing: 16,
              runSpacing: 8,
              children: [
                _InspectorMiniFact(
                  label: 'Priority',
                  value: assignment['priority']?.toString() ?? 'Normal',
                ),
                _InspectorMiniFact(
                  label: 'Condition',
                  value: assignment['condition_label']?.toString() ?? '-',
                ),
                _InspectorMiniFact(
                  label: 'Assigned',
                  value: (assignment['assigned_date']?.toString() ?? '-')
                      .split(' ')
                      .first,
                ),
              ],
            ),
            const SizedBox(height: 12),
            SizedBox(
              width: double.infinity,
              child: FilledButton.icon(
                onPressed: onInspect,
                icon: const Icon(Icons.fact_check_outlined),
                label: Text(
                  status == 'In Progress'
                      ? 'Continue Inspection'
                      : 'Inspect',
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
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

class _InspectorMiniFact extends StatelessWidget {
  const _InspectorMiniFact({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: const TextStyle(
            color: Color(0xFF64748B),
            fontSize: 12,
            fontWeight: FontWeight.w700,
          ),
        ),
        Text(value, style: const TextStyle(fontWeight: FontWeight.w900)),
      ],
    );
  }
}

class _InspectorEmptyCard extends StatelessWidget {
  const _InspectorEmptyCard();

  @override
  Widget build(BuildContext context) {
    return Card(
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: _appBorder),
      ),
      child: const Padding(
        padding: EdgeInsets.all(20),
        child: Center(
          child: Column(
            children: [
              Icon(
                Icons.assignment_late_outlined,
                color: _appMutedText,
                size: 34,
              ),
              SizedBox(height: 8),
              Text(
                'No active inspection assignments.',
                style: TextStyle(
                  color: _appMutedText,
                  fontWeight: FontWeight.w700,
                ),
                textAlign: TextAlign.center,
              ),
            ],
          ),
        ),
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

class _ModePill extends StatelessWidget {
  const _ModePill({required this.icon, required this.label});

  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      decoration: BoxDecoration(
        color: _appTint,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 16, color: _appPrimary),
          const SizedBox(width: 6),
          Text(
            label,
            style: const TextStyle(
              color: _appPrimary,
              fontWeight: FontWeight.w800,
            ),
          ),
        ],
      ),
    );
  }
}
