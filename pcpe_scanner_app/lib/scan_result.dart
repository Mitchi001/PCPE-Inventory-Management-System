part of 'main.dart';

enum _ScanResultType { success, warning, danger }

class _ScanResult {
  const _ScanResult({
    required this.type,
    required this.title,
    required this.message,
    this.detail,
  });

  factory _ScanResult.success({
    required String title,
    required String message,
    String? detail,
  }) {
    return _ScanResult(
      type: _ScanResultType.success,
      title: title,
      message: message,
      detail: detail,
    );
  }

  factory _ScanResult.warning({
    required String title,
    required String message,
    String? detail,
  }) {
    return _ScanResult(
      type: _ScanResultType.warning,
      title: title,
      message: message,
      detail: detail,
    );
  }

  factory _ScanResult.danger({
    required String title,
    required String message,
    String? detail,
  }) {
    return _ScanResult(
      type: _ScanResultType.danger,
      title: title,
      message: message,
      detail: detail,
    );
  }

  final _ScanResultType type;
  final String title;
  final String message;
  final String? detail;
}

class _ScanResultCard extends StatelessWidget {
  const _ScanResultCard({required this.result});

  final _ScanResult result;

  @override
  Widget build(BuildContext context) {
    final detail = result.detail?.trim() ?? '';
    final colors = _colorsFor(result.type);

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: colors.background,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: colors.border),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 42,
            height: 42,
            decoration: BoxDecoration(
              color: colors.iconBackground,
              shape: BoxShape.circle,
            ),
            child: Icon(_iconFor(result.type), color: colors.foreground),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  result.title,
                  style: TextStyle(
                    color: colors.foreground,
                    fontSize: 16,
                    fontWeight: FontWeight.w900,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  result.message,
                  style: TextStyle(
                    color: colors.body,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                if (detail.isNotEmpty) ...[
                  const SizedBox(height: 6),
                  Text(detail, style: TextStyle(color: colors.body)),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }

  IconData _iconFor(_ScanResultType type) {
    switch (type) {
      case _ScanResultType.success:
        return Icons.check_circle;
      case _ScanResultType.warning:
        return Icons.warning_amber_rounded;
      case _ScanResultType.danger:
        return Icons.error;
    }
  }

  _ScanResultColors _colorsFor(_ScanResultType type) {
    switch (type) {
      case _ScanResultType.success:
        return const _ScanResultColors(
          background: Color(0xFFF0FDF4),
          border: Color(0xFF86EFAC),
          iconBackground: Color(0xFFDCFCE7),
          foreground: Color(0xFF166534),
          body: Color(0xFF14532D),
        );
      case _ScanResultType.warning:
        return const _ScanResultColors(
          background: Color(0xFFFFFBEB),
          border: Color(0xFFFCD34D),
          iconBackground: Color(0xFFFEF3C7),
          foreground: Color(0xFF92400E),
          body: Color(0xFF78350F),
        );
      case _ScanResultType.danger:
        return const _ScanResultColors(
          background: Color(0xFFFEF2F2),
          border: Color(0xFFFCA5A5),
          iconBackground: Color(0xFFFEE2E2),
          foreground: Color(0xFF991B1B),
          body: Color(0xFF7F1D1D),
        );
    }
  }
}

class _ScanResultColors {
  const _ScanResultColors({
    required this.background,
    required this.border,
    required this.iconBackground,
    required this.foreground,
    required this.body,
  });

  final Color background;
  final Color border;
  final Color iconBackground;
  final Color foreground;
  final Color body;
}
