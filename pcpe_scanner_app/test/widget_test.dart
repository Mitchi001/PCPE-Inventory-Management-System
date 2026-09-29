import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:pcpe_scanner_app/main.dart';

void main() {
  testWidgets('shows login screen', (WidgetTester tester) async {
    SharedPreferences.setMockInitialValues({});

    await tester.pumpWidget(const PcpeScannerApp());
    await tester.pump();

    expect(find.text('PCPE Scanner'), findsOneWidget);
    expect(find.text('Sign in'), findsOneWidget);
    expect(find.text('Join a scanning session'), findsOneWidget);
    expect(find.text('Server settings'), findsOneWidget);
    for (final field in tester.widgetList<TextField>(find.byType(TextField))) {
      expect(field.controller!.text, isEmpty);
    }
  });

  testWidgets(
    'validates each credential and lets users reveal their password',
    (tester) async {
      SharedPreferences.setMockInitialValues({});
      await tester.pumpWidget(const PcpeScannerApp());
      await tester.pump();

      await tester.tap(find.text('Sign in'));
      await tester.pumpAndSettle();
      expect(find.text('Enter your username.'), findsOneWidget);
      expect(find.text('Enter your password.'), findsOneWidget);

      await tester.enterText(find.byType(TextFormField).first, 'staff');
      await tester.enterText(find.byType(TextFormField).last, 'my-password');
      await tester.pumpAndSettle();
      expect(find.text('Enter your username.'), findsNothing);
      expect(find.text('Enter your password.'), findsNothing);
      expect(
        tester.widget<TextField>(find.byType(TextField).last).obscureText,
        isTrue,
      );

      await tester.tap(find.byTooltip('Show password'));
      await tester.pump();
      expect(
        tester.widget<TextField>(find.byType(TextField).last).obscureText,
        isFalse,
      );
      expect(find.byTooltip('Hide password'), findsOneWidget);
    },
  );

  testWidgets(
    'login actions remain reachable on a small screen with large text',
    (tester) async {
      SharedPreferences.setMockInitialValues({});
      tester.view.physicalSize = const Size(320, 568);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      await tester.pumpWidget(
        MaterialApp(
          builder: (context, child) => MediaQuery(
            data: MediaQuery.of(
              context,
            ).copyWith(textScaler: const TextScaler.linear(2)),
            child: child!,
          ),
          home: const LoginScreen(),
        ),
      );
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);

      await tester.ensureVisible(find.text('Server settings'));
      await tester.tap(find.text('Server settings'));
      await tester.pumpAndSettle();
      expect(find.byType(ServerSettingsDialog), findsOneWidget);
      await tester.tap(find.text('Cancel'));
      await tester.pumpAndSettle();

      await tester.ensureVisible(find.text('Join a scanning session'));
      await tester.tap(find.text('Join a scanning session'));
      await tester.pumpAndSettle();
      expect(find.byType(HelperJoinScreen), findsOneWidget);
    },
  );
  testWidgets('helper join requires an entered name before previewing a QR', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(const MaterialApp(home: HelperJoinScreen()));
    await tester.pump();
    expect(find.text('Your name'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('Review invitation'),
      200,
      scrollable: find.byWidgetPredicate(
        (widget) =>
            widget is Scrollable && widget.axisDirection == AxisDirection.down,
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Review invitation'));
    await tester.pump();
    expect(
      find.text('Enter your name (up to 120 characters).'),
      findsOneWidget,
    );
  });
}
