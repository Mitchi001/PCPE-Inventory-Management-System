import 'package:flutter/material.dart';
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
  testWidgets('helper join requires an entered name before previewing a QR', (tester) async {
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(const MaterialApp(home: HelperJoinScreen()));
    await tester.pump();
    expect(find.text('Your name'), findsOneWidget);
    await tester.ensureVisible(find.text('Review invitation'));
    await tester.tap(find.text('Review invitation'));
    await tester.pump();
    expect(find.text('Enter your name (up to 120 characters).'), findsOneWidget);
  });
}
