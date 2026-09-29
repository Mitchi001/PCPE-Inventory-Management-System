part of 'main.dart';

Map<String, dynamic>? _scannerInventoryFromResponse(
  Map<String, dynamic> response,
) {
  if (![
    'assigned',
    'none',
    'ambiguous',
  ].contains(response['assignment_state'])) {
    throw const ApiException(
      'Cannot determine your assigned inventory. Check that the scanner backend is up to date.',
    );
  }
  if (response['assignment_state'] != 'assigned') return null;
  final inventory = response['inventory'];
  if (inventory is! Map ||
      inventory['scope_type'] != 'all' ||
      inventory['parent_inventory_session_id'] != null ||
      _intValue(inventory['inventory_count_session_id']) <= 0) {
    throw const ApiException(
      'Your scanner assignment must be a main inventory. Check the assignment in the web dashboard.',
    );
  }
  return Map<String, dynamic>.from(inventory);
}

bool _sessionCanScan(Map<String, dynamic> session) =>
    _intValue(session['status_id']) == 13 &&
    (session['helper_scope_status_id'] == null ||
        _intValue(session['helper_scope_status_id']) == 13);

String _sessionStatus(Map<String, dynamic> session) =>
    session['status_label']?.toString() ??
    switch (_intValue(session['status_id'])) {
      12 => 'Planned',
      13 => 'Ongoing',
      14 => 'Completed',
      15 => 'Cancelled',
      16 => 'Paused',
      _ => 'Unavailable',
    };

String _sessionScanHint(Map<String, dynamic> session) {
  if (_intValue(session['status_id']) == 13 && !_sessionCanScan(session)) {
    return 'Scanning is available when your helper session is ongoing.';
  }
  return switch (_intValue(session['status_id'])) {
    12 => 'Scanning opens when this session starts.',
    14 => 'This session is completed. Scan history is still available.',
    15 => 'This session is cancelled. Select another session to scan.',
    16 => 'Scanning is paused until this session resumes.',
    _ => 'Scanning is available only for an ongoing session.',
  };
}

String _sessionScope(Map<String, dynamic> session) {
  final scope =
      session['scope_label']?.toString() ??
      session['scope_value']?.toString() ??
      'Assigned assets';
  return scope.toLowerCase() == 'all: all assets' ? 'All assets' : scope;
}

class _InventoryPage extends StatelessWidget {
  const _InventoryPage({required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) => Theme(
    data: Theme.of(context).copyWith(
      cardTheme: CardThemeData(
        color: Colors.white,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: const BorderSide(color: _appBorder),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: _appPrimary,
          foregroundColor: Colors.white,
          minimumSize: const Size(64, 50),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: _appPrimary,
          minimumSize: const Size(64, 48),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
        ),
      ),
    ),
    child: child,
  );
}

class _SessionSummary extends StatelessWidget {
  const _SessionSummary({
    required this.session,
    this.showProgress = false,
  });
  final Map<String, dynamic> session;
  final bool showProgress;

  @override
  Widget build(BuildContext context) {
    final counted = _intValue(session['unique_scanned_assets']);
    final target = _intValue(session['target_assets']);
    final remaining = max(0, target - counted);
    final progress = target > 0 ? (counted / target).clamp(0.0, 1.0) : 0.0;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            _StatusPill(status: _sessionStatus(session)),
          ],
        ),
        const SizedBox(height: 12),
        Text(
          session['session_name']?.toString() ?? 'Inventory session',
          style: const TextStyle(
            fontSize: 20,
            fontWeight: FontWeight.w800,
            color: _appText,
          ),
        ),
        const SizedBox(height: 4),
        Text(
          _sessionScope(session),
          style: const TextStyle(color: _appMutedText),
        ),
        if (showProgress) ...[
          const SizedBox(height: 16),
          ClipRRect(
            borderRadius: BorderRadius.circular(8),
            child: LinearProgressIndicator(
              value: progress,
              minHeight: 8,
              color: _appPrimary,
              backgroundColor: _appBorder,
              semanticsLabel: '$counted of $target assets counted',
            ),
          ),
          const SizedBox(height: 10),
          Text(
            '$counted of $target assets counted',
            style: const TextStyle(
              fontWeight: FontWeight.w700,
              color: _appText,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            '$remaining remaining',
            style: const TextStyle(color: _appMutedText),
          ),
        ],
      ],
    );
  }
}

class _InventoryEmptyState extends StatelessWidget {
  const _InventoryEmptyState({
    required this.title,
    required this.message,
    this.action,
  });
  final String title;
  final String message;
  final Widget? action;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 32),
    child: Column(
      children: [
        const Icon(Icons.qr_code_scanner, size: 44, color: _appPrimary),
        const SizedBox(height: 16),
        Text(
          title,
          textAlign: TextAlign.center,
          style: const TextStyle(
            fontSize: 20,
            fontWeight: FontWeight.w800,
            color: _appText,
          ),
        ),
        const SizedBox(height: 8),
        Text(
          message,
          textAlign: TextAlign.center,
          style: const TextStyle(color: _appMutedText, height: 1.5),
        ),
        if (action != null) ...[const SizedBox(height: 20), action!],
      ],
    ),
  );
}
