import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:pcpe_scanner_app/api_service.dart';
import 'package:pcpe_scanner_app/main.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  for (final choice in ['Same as expected — CBM Office', 'Library', 'Other / Unlisted location']) {
    testWidgets('scan requires and saves explicit location: $choice', (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final saves = <Map<String, dynamic>>[];
      final api = ApiService(client: MockClient((request) async {
        final body = jsonDecode(request.body) as Map<String, dynamic>;
        if (body['action'] == 'scan') saves.add(body);
        return http.Response(jsonEncode({
          'asset_found': true, 'asset_name': 'Laptop', 'property_number': body['qr_code_string'],
          'expected_location': 'CBM Office', 'location_options': ['CBM Office', 'Library'],
          'is_duplicate': 0, 'message': 'Scan saved.', 'scan_status_label': 'Matched',
        }), 200);
      }));
      addTearDown(api.close);
      await tester.pumpWidget(MaterialApp(home: AssetScannerScreen(api: api, session: const {
        'inventory_count_session_id': 1, 'session_name': 'Annual inventory', 'status_id': 13,
      })));
      await tester.pumpAndSettle();

      Future<void> tap(Finder finder) async {
        if (finder.evaluate().isEmpty) {
          await tester.scrollUntilVisible(finder, 200, scrollable: find.byType(Scrollable).first);
        }
        await tester.ensureVisible(finder);
        await tester.pumpAndSettle();
        await Scrollable.ensureVisible(tester.element(finder), alignment: 0.5);
        await tester.pumpAndSettle();
        await tester.tap(finder);
        await tester.pumpAndSettle();
      }
      await tester.enterText(find.byType(TextField).first, 'BISU-2026-17');
      await tap(find.text('Find asset'));
      await tap(find.text('Confirm Scan'));
      expect(saves, isEmpty);
      expect(find.text('Select where you found this asset.'), findsOneWidget);
      await tap(find.byKey(const ValueKey('scanned-location-choice')));
      await tap(find.text(choice).last);
      if (choice.startsWith('Other')) {
        await tap(find.text('Confirm Scan'));
        expect(saves, isEmpty);
        expect(find.text('Enter the location where you found this asset.'), findsOneWidget);
        await tester.enterText(find.byKey(const ValueKey('other-scanned-location')), '  Storage Room 3  ');
        await tester.pumpAndSettle();
      }
      if (!choice.startsWith('Same')) {
        expect(find.text('This will be recorded as a location discrepancy for review.'), findsOneWidget);
      }
      await tap(find.text('Confirm Scan'));
      expect(saves, hasLength(1));
      expect(saves.single['scanned_location'], choice.startsWith('Same') ? 'CBM Office' : choice == 'Library' ? 'Library' : 'Storage Room 3');

      // A new asset must never inherit the preceding asset's location choice.
      await tester.ensureVisible(find.byType(TextField).first);
      await tester.enterText(find.byType(TextField).first, 'BISU-2026-18');
      await tap(find.text('Find asset'));
      await tap(find.text('Confirm Scan'));
      expect(saves, hasLength(1));
      expect(find.text('Select where you found this asset.'), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  }
}
