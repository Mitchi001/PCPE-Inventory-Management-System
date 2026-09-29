import 'package:flutter/material.dart';

import 'api_service.dart';

/// A point-in-time reachability check, independent of account authentication.
class ServerConnectionStatus extends StatefulWidget {
  const ServerConnectionStatus({
    super.key,
    required this.baseUrl,
    this.checkConnection,
    this.onServerSettings,
    this.actionsEnabled = true,
  });

  final String baseUrl;
  final Future<void> Function(String baseUrl)? checkConnection;
  final VoidCallback? onServerSettings;
  final bool actionsEnabled;

  @override
  State<ServerConnectionStatus> createState() => _ServerConnectionStatusState();
}

class _ServerConnectionStatusState extends State<ServerConnectionStatus>
    with WidgetsBindingObserver {
  bool _checking = true;
  bool _available = false;
  int _requestId = 0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _check();
  }

  @override
  void didUpdateWidget(covariant ServerConnectionStatus oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.baseUrl != widget.baseUrl) _check();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed &&
        ModalRoute.of(context)?.isCurrent != false) {
      _check();
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  static Future<void> _probe(String baseUrl) async {
    final api = ApiService.withBaseUrl(baseUrl);
    try {
      await api.health();
    } finally {
      api.close();
    }
  }

  Future<void> _check() async {
    final requestId = ++_requestId;
    setState(() => _checking = true);
    var available = false;
    try {
      await (widget.checkConnection ?? _probe)(widget.baseUrl);
      available = true;
    } catch (_) {
      // Keep transport details out of the login screen.
    }
    if (!mounted || requestId != _requestId) return;
    setState(() {
      _checking = false;
      _available = available;
    });
  }

  @override
  Widget build(BuildContext context) {
    final color = _checking
        ? const Color(0xFF64748B)
        : _available
        ? const Color(0xFF166534)
        : const Color(0xFF9A3412);
    final label = _checking
        ? 'Checking server…'
        : _available
        ? 'Server available'
        : 'Cannot reach server';

    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Semantics(
          liveRegion: true,
          child: Wrap(
            alignment: WrapAlignment.center,
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 8,
            runSpacing: 8,
            children: [
              if (_checking)
                SizedBox(
                  width: 14,
                  height: 14,
                  child: CircularProgressIndicator(
                    strokeWidth: 2,
                    color: color,
                  ),
                )
              else
                Icon(
                  _available ? Icons.check_circle_outline : Icons.wifi_off,
                  size: 18,
                  color: color,
                ),
              Text(
                label,
                textAlign: TextAlign.center,
                style: TextStyle(color: color),
              ),
            ],
          ),
        ),
        if (!_checking && !_available) ...[
          const SizedBox(height: 6),
          const Text(
            'Check your network connection and server settings.',
            textAlign: TextAlign.center,
            style: TextStyle(color: Color(0xFF64748B), fontSize: 13),
          ),
        ],
        Wrap(
          alignment: WrapAlignment.center,
          crossAxisAlignment: WrapCrossAlignment.center,
          spacing: 8,
          children: [
            if (!_checking)
              TextButton(
                onPressed: widget.actionsEnabled ? _check : null,
                child: Text(_available ? 'Check again' : 'Retry'),
              ),
            if (widget.onServerSettings != null)
              TextButton.icon(
                onPressed: widget.actionsEnabled
                    ? widget.onServerSettings
                    : null,
                icon: const Icon(Icons.settings_outlined, size: 18),
                label: const Text('Server settings'),
              ),
          ],
        ),
      ],
    );
  }
}
