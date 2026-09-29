part of 'main.dart';

class _HelperScanSummary extends StatelessWidget {
  const _HelperScanSummary({required this.session, this.helperName});

  final Map<String, dynamic> session;
  final String? helperName;

  @override
  Widget build(BuildContext context) => Card(
    child: Padding(
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          LayoutBuilder(
            builder: (context, constraints) {
              final title = Text(
                session['session_name']?.toString() ?? 'Inventory session',
                style: const TextStyle(
                  fontSize: 18,
                  fontWeight: FontWeight.w800,
                  color: _appText,
                ),
              );
              final status = _StatusPill(status: _sessionStatus(session));
              if (constraints.maxWidth < 300 ||
                  MediaQuery.textScalerOf(context).scale(18) > 23) {
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [title, const SizedBox(height: 8), status],
                );
              }
              return Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(child: title),
                  const SizedBox(width: 8),
                  status,
                ],
              );
            },
          ),
          const SizedBox(height: 10),
          Text.rich(
            TextSpan(
              children: [
                const TextSpan(
                  text: 'Helper: ',
                  style: TextStyle(fontWeight: FontWeight.w600),
                ),
                TextSpan(
                  text: helperName?.trim().isNotEmpty == true
                      ? helperName
                      : 'Helper',
                ),
              ],
            ),
            style: const TextStyle(color: _appText),
          ),
          const SizedBox(height: 8),
          const Text(
            'Assigned locations',
            style: TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: _appMutedText,
            ),
          ),
          const SizedBox(height: 2),
          Text(
            session['helper_office_name']?.toString().trim().isNotEmpty == true
                ? session['helper_office_name'].toString()
                : 'Assigned office',
            style: const TextStyle(color: _appText, height: 1.4),
          ),
        ],
      ),
    ),
  );
}

class _HelperScanAction extends StatelessWidget {
  const _HelperScanAction({required this.onOpen});

  final VoidCallback? onOpen;

  @override
  Widget build(BuildContext context) => Card(
    color: _appTint,
    child: Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Row(
            children: [
              Icon(Icons.qr_code_scanner, size: 32, color: _appPrimary),
              SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Ready to scan',
                      style: TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w800,
                        color: _appText,
                      ),
                    ),
                    SizedBox(height: 3),
                    Text(
                      'Point your camera at an asset QR code.',
                      style: TextStyle(color: _appMutedText, height: 1.4),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 14),
          FilledButton.icon(
            onPressed: onOpen,
            icon: const Icon(Icons.photo_camera_outlined),
            label: const Text('Scan QR code'),
          ),
        ],
      ),
    ),
  );
}
