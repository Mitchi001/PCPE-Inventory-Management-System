import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:pcpe_scanner_app/main.dart';

void main() {
  testWidgets('shows login screen', (WidgetTester tester) async {
    SharedPreferences.setMockInitialValues({});

    await tester.pumpWidget(const PcpeScannerApp());
    await tester.pump();

    expect(find.text('PCPE Inventory Scanner'), findsOneWidget);
    expect(find.text('Log In'), findsOneWidget);
  });
}
