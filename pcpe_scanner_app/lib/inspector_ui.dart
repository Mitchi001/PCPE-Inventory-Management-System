part of 'main.dart';

List<Map<String, dynamic>> _inspectionMaps(dynamic value) =>
    (value as List? ?? [])
        .whereType<Map>()
        .map((item) => Map<String, dynamic>.from(item))
        .toList();

String _inspectionText(dynamic value, [String fallback = 'Not recorded']) {
  final text = value?.toString().trim() ?? '';
  return text.isEmpty ? fallback : text;
}

class InspectorHomeScreen extends StatefulWidget {
  const InspectorHomeScreen({super.key, required this.user, this.api});
  final Map<String, dynamic> user;
  final ApiService? api;
  @override
  State<InspectorHomeScreen> createState() => _InspectorHomeScreenState();
}

class _InspectorHomeScreenState extends State<InspectorHomeScreen> {
  late final ApiService _api = widget.api ?? ApiService();
  bool _loading = true;
  bool _loaded = false;
  bool _assignmentLimitReached = false;
  bool _opening = false;
  String _message = '';
  int _selectedIndex = 0;
  String _filter = 'All active';
  Map<String, dynamic> _stats = {};
  List<Map<String, dynamic>> _assignments = [];
  List<Map<String, dynamic>> _history = [];

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    if (widget.api == null) _api.close();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _message = '';
    });
    try {
      final responses = await Future.wait([
        _api.getInspectionDashboard(),
        _api.getInspectionAssignments(),
        _api.getInspectionHistory(),
      ]);
      if (!mounted) return;
      setState(() {
        _stats = Map<String, dynamic>.from(responses[0]['stats'] ?? {});
        _assignmentLimitReached =
            _inspectionMaps(responses[1]['assignments']).length >= 200;
        _assignments = _inspectionMaps(responses[1]['assignments'])
            .where(
              (item) => !['Completed', 'Cancelled'].contains(item['status']),
            )
            .toList();
        _history = _inspectionMaps(responses[2]['records']);
        _loaded = true;
      });
    } catch (error) {
      if (mounted) {
        setState(
          () => _message = error is ApiException
              ? error.message
              : 'Unable to load inspections. Check your connection and retry.',
        );
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _navigate(int index, [String? filter]) => setState(() {
    _selectedIndex = index;
    if (filter != null) _filter = filter;
  });

  Future<void> _openInspection(Map<String, dynamic> assignment) async {
    if (_opening) return;
    setState(() {
      _opening = true;
      _message = '';
    });
    try {
      final detail = await _api.getInspectionDetail(
        _intValue(assignment['inspection_assignment_id']),
      );
      if (!mounted) return;
      await Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) => _InspectorAssignmentPage(detail: detail, api: _api),
        ),
      );
      if (mounted) await _load();
    } catch (error) {
      if (mounted) {
        setState(
          () => _message = error is ApiException
              ? error.message
              : 'Unable to open this inspection. Please retry.',
        );
      }
    } finally {
      if (mounted) setState(() => _opening = false);
    }
  }

  List<Widget> _home() {
    final name = _inspectionText(
      widget.user['full_name'],
      _inspectionText(
        [
          widget.user['first_name'],
          widget.user['last_name'],
        ].whereType<String>().where((s) => s.trim().isNotEmpty).join(' '),
        _inspectionText(widget.user['username'], 'Inspector'),
      ),
    );
    return [
      Text(
        'Hello, $name',
        style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w800),
      ),
      const Text('Inspector', style: TextStyle(color: _appMutedText)),
      const SizedBox(height: 24),
      const _InspectionHeading('Your inspections'),
      if (_loaded) ...[
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            ActionChip(
              label: Text('Pending ${_intValue(_stats['pending'])}'),
              onPressed: () => _navigate(1, 'Pending'),
            ),
            ActionChip(
              label: Text('In progress ${_intValue(_stats['in_progress'])}'),
              onPressed: () => _navigate(1, 'In progress'),
            ),
            ActionChip(
              label: Text('Completed ${_intValue(_stats['completed'])}'),
              onPressed: () => _navigate(2),
            ),
          ],
        ),
        const SizedBox(height: 20),
        if (_assignments.isEmpty)
          _InspectionPanel(
            children: [
              const Icon(Icons.task_alt, size: 36, color: _appPrimary),
              const _InspectionHeading('No inspections waiting'),
              const Text(
                'New assignments will appear here. You can review your saved results in History.',
              ),
              const SizedBox(height: 14),
              OutlinedButton(
                onPressed: () => _navigate(2),
                child: const Text('View completed inspections'),
              ),
            ],
          )
        else ...[
          const _InspectionHeading('Next assignments'),
          ..._assignments.take(3).map(_assignmentCard),
          OutlinedButton(
            onPressed: () => _navigate(1, 'All active'),
            child: const Text('View all work'),
          ),
        ],
      ],
    ];
  }

  Widget _assignmentCard(Map<String, dynamic> item) => _InspectionPanel(
    children: [
      Text(
        _inspectionText(item['asset_name'], 'Asset inspection'),
        style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w800),
      ),
      const SizedBox(height: 8),
      _StatusPill(status: _inspectionText(item['status'], 'Assigned')),
      const SizedBox(height: 10),
      Text(
        _inspectionText(
          item['property_number'],
          'Property number not assigned',
        ),
      ),
      Text(
        _inspectionText(item['current_location'], 'Location not recorded'),
        style: const TextStyle(color: _appMutedText),
      ),
      const SizedBox(height: 10),
      Text(
        _inspectionText(item['reason_for_inspection'], 'No reason provided.'),
      ),
      const SizedBox(height: 8),
      Text('Priority: ${_inspectionText(item['priority'], 'Normal')}'),
      const SizedBox(height: 14),
      OutlinedButton.icon(
        onPressed: _opening ? null : () => _openInspection(item),
        icon: const Icon(Icons.arrow_forward),
        label: const Text('Review assignment'),
      ),
    ],
  );

  List<Widget> _work() {
    final items = _assignments
        .where(
          (item) => switch (_filter) {
            'Pending' => item['status'] != 'In Progress',
            'In progress' => item['status'] == 'In Progress',
            'Needs clarification' =>
              item['status'] == 'Returned for Clarification',
            _ => true,
          },
        )
        .toList();
    return [
      const _InspectionHeading('Assigned work'),
      const Text(
        'Review an assignment, then start or continue its inspection.',
      ),
      const SizedBox(height: 14),
      Wrap(
        spacing: 8,
        runSpacing: 8,
        children: [
          for (final filter in [
            'All active',
            'Pending',
            'In progress',
            'Needs clarification',
          ])
            ChoiceChip(
              label: Text(filter),
              selected: _filter == filter,
              onSelected: (_) => setState(() => _filter = filter),
            ),
        ],
      ),
      const SizedBox(height: 18),
      if (_loaded && items.isEmpty)
        const _InspectionPanel(
          children: [
            Text('No assignments in this view.'),
            Text('Choose another filter or refresh to check for new work.'),
          ],
        ),
      ...items.map(_assignmentCard),
      if (_assignmentLimitReached)
        const Text(
          'Showing work from the first 200 assignments returned by the server.',
        ),
    ];
  }

  List<Widget> _historyView() => [
    const _InspectionHeading('Inspection history'),
    const Text(
      'Your submitted inspection results. Open a record to review the saved findings.',
    ),
    const SizedBox(height: 18),
    if (_loaded && _history.isEmpty)
      const _InspectionPanel(
        children: [
          Icon(Icons.history, color: _appPrimary, size: 36),
          _InspectionHeading('No inspection results yet'),
          Text('Submitted results will appear here.'),
        ],
      ),
    for (final record in _history)
      _InspectionPanel(
        children: [
          Text(
            _inspectionText(record['asset_name'], 'Asset inspection'),
            style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 19),
          ),
          Text(_inspectionText(record['property_number'])),
          const SizedBox(height: 8),
          Text('Inspected: ${_inspectionText(record['inspection_date'])}'),
          Text(
            'Condition: ${_inspectionText(record['observed_condition_label'])}',
          ),
          Text('Result: ${_inspectionText(record['inspection_status'])}'),
          const SizedBox(height: 12),
          OutlinedButton(
            onPressed: () => Navigator.of(context).push(
              MaterialPageRoute<void>(
                builder: (_) => _InspectorRecordPage(record: record),
              ),
            ),
            child: const Text('View result'),
          ),
        ],
      ),
    if (_history.length >= 200)
      const Text('Showing the latest 200 inspection results.'),
  ];

  @override
  Widget build(BuildContext context) => _InventoryPage(
    child: Scaffold(
      backgroundColor: _appBackground,
      appBar: AppBar(
        title: Text(
          [
            'Inspector',
            'Inspection work',
            'Inspection history',
          ][_selectedIndex],
        ),
        actions: [
          IconButton(
            tooltip: 'Refresh inspections',
            onPressed: _loading || _opening ? null : _load,
            icon: const Icon(Icons.refresh),
          ),
          IconButton(
            tooltip: 'Log Out',
            onPressed: () => _logout(context),
            icon: const Icon(Icons.logout),
          ),
        ],
      ),
      bottomNavigationBar: _inspectorNavigationBar(
        selectedIndex: _selectedIndex,
        onDestinationSelected: _navigate,
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          if (!_loading && !_opening) await _load();
        },
        child: ListView(
          key: ValueKey('inspector-$_selectedIndex-$_filter'),
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(20),
          children: [
            if (_loading || _opening) ...[
              const LinearProgressIndicator(),
              const SizedBox(height: 16),
            ],
            if (_message.isNotEmpty) ...[
              _MessageBox(message: _message, danger: true),
              TextButton(
                onPressed: _loading || _opening ? null : _load,
                child: const Text('Retry'),
              ),
            ],
            ...switch (_selectedIndex) {
              1 => _work(),
              2 => _historyView(),
              _ => _home(),
            },
          ],
        ),
      ),
    ),
  );
}

class _InspectorAssignmentPage extends StatefulWidget {
  const _InspectorAssignmentPage({required this.detail, required this.api});
  final Map<String, dynamic> detail;
  final ApiService api;
  @override
  State<_InspectorAssignmentPage> createState() =>
      _InspectorAssignmentPageState();
}

class _InspectorAssignmentPageState extends State<_InspectorAssignmentPage> {
  late Map<String, dynamic> _detail = widget.detail;
  bool _starting = false;
  String _error = '';
  Future<void> _start() async {
    if (_starting) return;
    setState(() {
      _starting = true;
      _error = '';
    });
    try {
      final assignment = Map<String, dynamic>.from(_detail['assignment'] ?? {});
      final id = _intValue(assignment['inspection_assignment_id']);
      if (assignment['status'] != 'In Progress') {
        await widget.api.startInspection(id);
      }
      final detail = await widget.api.getInspectionDetail(id);
      if (!mounted) return;
      setState(() => _detail = detail);
      if (detail['assignment']?['status'] != 'In Progress') {
        throw const ApiException(
          'This assignment is no longer in progress. Review its current status.',
        );
      }
      await Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) =>
              InspectorInspectionScreen(detail: detail, api: widget.api),
        ),
      );
      if (mounted) Navigator.of(context).pop();
    } catch (error) {
      if (mounted) {
        setState(
          () => _error = error is ApiException
              ? error.message
              : 'Unable to start the inspection. Please retry.',
        );
      }
    } finally {
      if (mounted) setState(() => _starting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final assignment = Map<String, dynamic>.from(_detail['assignment'] ?? {});
    final asset = Map<String, dynamic>.from(_detail['asset'] ?? {});
    final status = assignment['status'];
    final canStart = [
      'Assigned',
      'Pending',
      'In Progress',
      'Returned for Clarification',
    ].contains(status);
    return _InventoryPage(
      child: Scaffold(
        appBar: AppBar(title: const Text('Review assignment')),
        body: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            _InspectionPanel(
              children: [
                Text(
                  _inspectionText(
                    asset['asset_name'],
                    _inspectionText(
                      assignment['asset_name'],
                      'Asset inspection',
                    ),
                  ),
                  style: const TextStyle(
                    fontSize: 24,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 10),
                _StatusPill(status: _inspectionText(status)),
                _InspectionFact(
                  'Property number',
                  asset['property_number'] ?? assignment['property_number'],
                ),
                _InspectionFact('Location', asset['current_location']),
                _InspectionFact('Current condition', asset['condition_label']),
                _InspectionFact(
                  'Reason for inspection',
                  assignment['reason_for_inspection'],
                ),
                _InspectionFact('Priority', assignment['priority']),
                _InspectionFact('Assigned by', assignment['assigned_by_name']),
                _InspectionFact('Assigned date', assignment['assigned_date']),
              ],
            ),
            if (_inspectionMaps(_detail['group_assets']).length > 1)
              _InspectorDeliveryAssetsSection(
                assets: _inspectionMaps(_detail['group_assets']),
              ),
            if (_error.isNotEmpty) _MessageBox(message: _error, danger: true),
            const SizedBox(height: 16),
            if (canStart) ...[
              const Text(
                'Start when you are ready to verify the asset and record your findings.',
              ),
              const SizedBox(height: 14),
              FilledButton.icon(
                onPressed: _starting ? null : _start,
                icon: const Icon(Icons.fact_check_outlined),
                label: Text(
                  _starting
                      ? 'Opening inspection…'
                      : status == 'In Progress'
                      ? 'Continue inspection'
                      : 'Start inspection',
                ),
              ),
            ] else ...[
              Text(
                ['Completed', 'Cancelled'].contains(status)
                    ? 'This assignment is closed. Its saved results are read-only.'
                    : 'This assignment cannot be started from the scanner. Check its status in the web dashboard.',
              ),
              for (final record in _inspectionMaps(
                _detail['current_inspections'],
              ))
                _InspectionRecord(record: record),
            ],
          ],
        ),
      ),
    );
  }
}

class _InspectorRecordPage extends StatelessWidget {
  const _InspectorRecordPage({required this.record});
  final Map<String, dynamic> record;
  @override
  Widget build(BuildContext context) => _InventoryPage(
    child: Scaffold(
      appBar: AppBar(title: const Text('Inspection result')),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          const Text(
            'Saved result · Read-only',
            style: TextStyle(color: _appMutedText),
          ),
          const SizedBox(height: 12),
          _InspectionRecord(record: record),
        ],
      ),
    ),
  );
}

class _InspectionRecord extends StatelessWidget {
  const _InspectionRecord({required this.record});
  final Map<String, dynamic> record;
  @override
  Widget build(BuildContext context) => _InspectionPanel(
    children: [
      _InspectionHeading(
        _inspectionText(record['asset_name'], 'Inspection findings'),
      ),
      _InspectionFact('Property number', record['property_number']),
      _InspectionFact('Inspection date', record['inspection_date']),
      _InspectionFact('Inspector', record['inspector_name']),
      _InspectionFact('Result', record['inspection_status']),
      _InspectionFact('Observed condition', record['observed_condition_label']),
      _InspectionFact('Observed location', record['observed_location']),
      for (final entry in {
        'identity_verified': 'Identity',
        'location_verified': 'Location',
        'condition_verified': 'Condition',
      }.entries)
        _InspectionFact(
          '${entry.value} verification',
          record[entry.key] == null
              ? null
              : (record[entry.key] == true || _intValue(record[entry.key]) == 1
                    ? 'Verified'
                    : 'Not verified'),
        ),
      _InspectionFact('Findings', record['findings']),
      if (_inspectionText(record['unserviceable_reason'], '').isNotEmpty)
        _InspectionFact(
          'Reason for unserviceable condition',
          record['unserviceable_reason'],
        ),
      _InspectionFact('Remarks', record['remarks']),
    ],
  );
}

class _InspectionPanel extends StatelessWidget {
  const _InspectionPanel({required this.children});
  final List<Widget> children;
  @override
  Widget build(BuildContext context) => Card(
    margin: const EdgeInsets.only(bottom: 16),
    child: Padding(
      padding: const EdgeInsets.all(18),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: children,
      ),
    ),
  );
}

class _InspectionHeading extends StatelessWidget {
  const _InspectionHeading(this.text);
  final String text;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 12, top: 8),
    child: Text(
      text,
      style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800),
    ),
  );
}

class _InspectionFact extends StatelessWidget {
  const _InspectionFact(this.label, this.value);
  final String label;
  final dynamic value;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 12),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: const TextStyle(color: _appMutedText, fontSize: 13)),
        Text(_inspectionText(value)),
      ],
    ),
  );
}
