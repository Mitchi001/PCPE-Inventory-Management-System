part of 'main.dart';

bool _maintenanceClosed(Map<String, dynamic> log) =>
    ['resolved', 'beyond_repair', 'declined'].contains(_maintenanceStatus(log));

class _TechnicianFact extends StatelessWidget {
  const _TechnicianFact({required this.label, required this.value});
  final String label;
  final String value;
  @override
  Widget build(BuildContext context) => _InspectionFact(label, value);
}

NavigationBar _technicianNavigation(int index, ValueChanged<int> onSelected) =>
    NavigationBar(
      selectedIndex: index,
      onDestinationSelected: onSelected,
      destinations: const [
        NavigationDestination(
          icon: Icon(Icons.home_outlined),
          selectedIcon: Icon(Icons.home),
          label: 'Home',
        ),
        NavigationDestination(icon: Icon(Icons.qr_code_scanner), label: 'Scan'),
        NavigationDestination(
          icon: Icon(Icons.assignment_outlined),
          selectedIcon: Icon(Icons.assignment),
          label: 'Work',
        ),
        NavigationDestination(icon: Icon(Icons.history), label: 'History'),
      ],
    );

class TechnicianHomeScreen extends StatefulWidget {
  const TechnicianHomeScreen({super.key, required this.user, this.api});
  final Map<String, dynamic> user;
  final ApiService? api;
  @override
  State<TechnicianHomeScreen> createState() => _TechnicianHomeScreenState();
}

class _TechnicianHomeScreenState extends State<TechnicianHomeScreen> {
  late final ApiService _api = widget.api ?? ApiService();
  final TextEditingController _search = TextEditingController();
  bool _loading = true;
  bool _loaded = false;
  bool _opening = false;
  String _error = '';
  String _filter = 'All active';
  int _index = 0;
  List<Map<String, dynamic>> _logs = [];
  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _search.dispose();
    if (widget.api == null) _api.close();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = '';
    });
    try {
      final response = await _api.getMaintenanceLogs();
      if (!mounted) return;
      setState(() {
        _logs = _inspectionMaps(response['maintenance_logs']);
        _loaded = true;
      });
    } catch (error) {
      if (mounted) {
        setState(
          () => _error = error is ApiException
              ? error.message
              : 'Unable to load maintenance. Check your connection and retry.',
        );
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _navigate(int index, [String? filter]) async {
    if (_opening) return;
    if (index == 1) {
      setState(() => _opening = true);
      final destination = await Navigator.of(context).push<int>(
        MaterialPageRoute(
          builder: (_) => TechnicianMaintenanceScanScreen(api: _api),
        ),
      );
      if (!mounted) return;
      setState(() {
        _opening = false;
        _index = destination ?? _index;
      });
      await _load();
      return;
    }
    setState(() {
      _index = index;
      if (filter != null) _filter = filter;
    });
  }

  Future<void> _openJob(Map<String, dynamic> log) async {
    await Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => _TechnicianJobPage(log: log, api: _api),
      ),
    );
    if (mounted) await _load();
  }

  Widget _card(Map<String, dynamic> log) {
    final closed = _maintenanceClosed(log);
    return _InspectionPanel(
      children: [
        Text(
          _inspectionText(log['asset_name'], 'Maintenance asset'),
          style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w800),
        ),
        const SizedBox(height: 8),
        Text(_inspectionText(log['property_number'])),
        const SizedBox(height: 8),
        Align(
          alignment: Alignment.centerLeft,
          child: _StatusPill(
            status: _maintenanceStatusLabel(_maintenanceStatus(log)),
          ),
        ),
        const SizedBox(height: 12),
        Text(_inspectionText(log['fault_type'], 'Maintenance')),
        if (!closed &&
            (log['current_location'] ?? log['location_name']) != null)
          _InspectionFact(
            'Location',
            log['current_location'] ?? log['location_name'],
          ),
        _InspectionFact(
          closed ? 'Completed' : 'Scheduled date',
          closed ? log['resolved_at'] : log['maintenance_date'],
        ),
        if (closed)
          _InspectionFact(
            'Resulting condition',
            log['resulting_condition_label'],
          ),
        const SizedBox(height: 16),
        OutlinedButton(
          onPressed: () => _openJob(log),
          child: Text(closed ? 'View record' : 'View job'),
        ),
      ],
    );
  }

  List<Widget> _home() {
    final name = _inspectionText(
      widget.user['full_name'],
      _inspectionText(
        [
          widget.user['first_name'],
          widget.user['last_name'],
        ].whereType<String>().join(' ').trim(),
        _inspectionText(widget.user['username'], 'Technician'),
      ),
    );
    final active = _logs.where((log) => !_maintenanceClosed(log)).toList();
    int count(String status) =>
        _logs.where((log) => _maintenanceStatus(log) == status).length;
    return [
      Text(
        'Hello, $name',
        style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w800),
      ),
      const Text('Technician', style: TextStyle(color: _appMutedText)),
      const SizedBox(height: 20),
      const _InspectionHeading('Your maintenance work'),
      if (_loaded) ...[
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            ActionChip(
              label: Text('Scheduled ${count('scheduled')}'),
              onPressed: () => _navigate(2, 'Scheduled'),
            ),
            ActionChip(
              label: Text('Ongoing ${count('ongoing')}'),
              onPressed: () => _navigate(2, 'Ongoing'),
            ),
            ActionChip(
              label: Text('Resolved ${count('resolved')}'),
              onPressed: () => _navigate(3),
            ),
            if (count('requested') > 0)
              ActionChip(
                label: Text('Requested ${count('requested')}'),
                onPressed: () => _navigate(2, 'Requested'),
              ),
            if (count('beyond_repair') > 0)
              ActionChip(
                label: Text('Beyond repair ${count('beyond_repair')}'),
                onPressed: () => _navigate(3),
              ),
          ],
        ),
        const SizedBox(height: 20),
        if (active.isEmpty)
          _InspectionPanel(
            children: [
              const Icon(Icons.task_alt, size: 36, color: _appPrimary),
              const _InspectionHeading('No maintenance waiting'),
              const Text(
                'Refresh to check for new assignments, or review your completed work.',
              ),
              const SizedBox(height: 14),
              OutlinedButton(
                onPressed: () => _navigate(3),
                child: const Text('View history'),
              ),
            ],
          )
        else ...[
          const _InspectionHeading('Current assignments'),
          ...active.take(3).map(_card),
          OutlinedButton(
            onPressed: () => _navigate(2, 'All active'),
            child: const Text('View all work'),
          ),
        ],
      ],
    ];
  }

  List<Widget> _work() {
    final logs = _logs
        .where(
          (log) =>
              !_maintenanceClosed(log) &&
              (_filter == 'All active' ||
                  _maintenanceStatusLabel(_maintenanceStatus(log)) == _filter),
        )
        .toList();
    return [
      const _InspectionHeading('Assigned maintenance'),
      const Text('Review a job, then verify its asset before updating work.'),
      const SizedBox(height: 12),
      Wrap(
        spacing: 8,
        runSpacing: 8,
        children: [
          for (final filter in [
            'All active',
            'Scheduled',
            'Ongoing',
            'Requested',
          ])
            ChoiceChip(
              label: Text(filter),
              selected: _filter == filter,
              onSelected: (_) => setState(() => _filter = filter),
            ),
        ],
      ),
      const SizedBox(height: 18),
      if (_loaded && logs.isEmpty)
        const _InspectionPanel(
          children: [
            _InspectionHeading('No jobs in this view'),
            Text('Choose another filter or refresh to check for assignments.'),
          ],
        ),
      ...logs.map(_card),
    ];
  }

  List<Widget> _history() {
    final query = _search.text.trim().toLowerCase();
    final logs =
        _logs
            .where(
              (log) =>
                  _maintenanceClosed(log) &&
                  '${log['asset_name'] ?? ''} ${log['property_number'] ?? ''}'
                      .toLowerCase()
                      .contains(query),
            )
            .toList()
          ..sort(
            (a, b) => (b['resolved_at'] ?? b['maintenance_date'] ?? '')
                .toString()
                .compareTo(
                  (a['resolved_at'] ?? a['maintenance_date'] ?? '').toString(),
                ),
          );
    return [
      const _InspectionHeading('Maintenance history'),
      const Text('Saved outcomes and technician notes. Records are read-only.'),
      const SizedBox(height: 18),
      TextField(
        controller: _search,
        onChanged: (_) => setState(() {}),
        decoration: const InputDecoration(
          labelText: 'Search asset or property number',
          prefixIcon: Icon(Icons.search),
        ),
      ),
      const SizedBox(height: 18),
      if (_loaded && logs.isEmpty)
        _InspectionPanel(
          children: [
            _InspectionHeading(
              query.isEmpty
                  ? 'No maintenance history yet'
                  : 'No matching records',
            ),
            Text(
              query.isEmpty
                  ? 'Completed work will appear here.'
                  : 'Try another asset name or property number.',
            ),
          ],
        ),
      ...logs.map(_card),
    ];
  }

  @override
  Widget build(BuildContext context) => _InventoryPage(
    child: Scaffold(
      backgroundColor: _appBackground,
      appBar: AppBar(
        title: Text(
          _index == 2
              ? 'Maintenance work'
              : _index == 3
              ? 'Maintenance history'
              : 'Maintenance',
        ),
        actions: [
          IconButton(
            tooltip: 'Refresh maintenance',
            onPressed: _loading ? null : _load,
            icon: const Icon(Icons.refresh),
          ),
          IconButton(
            tooltip: 'Log Out',
            onPressed: () => _logout(context),
            icon: const Icon(Icons.logout),
          ),
        ],
      ),
      bottomNavigationBar: _technicianNavigation(_index, _navigate),
      body: RefreshIndicator(
        onRefresh: () async {
          if (!_loading) await _load();
        },
        child: ListView(
          key: ValueKey('technician-$_index-$_filter'),
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(20),
          children: [
            if (_loading) ...[
              const LinearProgressIndicator(),
              const SizedBox(height: 16),
            ],
            if (_error.isNotEmpty) ...[
              _MessageBox(message: _error, danger: true),
              TextButton(
                onPressed: _loading ? null : _load,
                child: const Text('Retry'),
              ),
            ],
            if (_logs.length >= 100)
              const Padding(
                padding: EdgeInsets.only(bottom: 16),
                child: Text(
                  'Showing the latest 100 jobs. Counts and search cover these loaded records.',
                ),
              ),
            ...switch (_index) {
              2 => _work(),
              3 => _history(),
              _ => _home(),
            },
          ],
        ),
      ),
    ),
  );
}

class _TechnicianJobPage extends StatelessWidget {
  const _TechnicianJobPage({required this.log, required this.api});
  final Map<String, dynamic> log;
  final ApiService api;
  @override
  Widget build(BuildContext context) {
    final closed = _maintenanceClosed(log);
    final status = _maintenanceStatus(log);
    return _InventoryPage(
      child: Scaffold(
        appBar: AppBar(
          title: Text(closed ? 'Maintenance record' : 'Review job'),
        ),
        body: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            if (closed) const Text('Saved record · Read-only'),
            _MaintenanceLogCard(log: log),
            if (status == 'scheduled' || status == 'ongoing') ...[
              const Text(
                'Verify the asset QR or property number before starting work or recording an outcome.',
              ),
              const SizedBox(height: 16),
              FilledButton.icon(
                icon: const Icon(Icons.qr_code_scanner),
                label: const Text('Verify asset'),
                onPressed: () async {
                  await Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (_) => TechnicianMaintenanceScanScreen(
                        api: api,
                        expectedLog: log,
                      ),
                    ),
                  );
                  if (context.mounted) Navigator.of(context).pop();
                },
              ),
            ] else if (!closed)
              const Text(
                'This request must be scheduled before work can start.',
              ),
          ],
        ),
      ),
    );
  }
}

class _MaintenanceLogCard extends StatelessWidget {
  const _MaintenanceLogCard({required this.log});
  final Map<String, dynamic> log;
  @override
  Widget build(BuildContext context) => _InspectionPanel(
    children: [
      _InspectionHeading(
        _inspectionText(log['asset_name'], 'Maintenance asset'),
      ),
      Align(
        alignment: Alignment.centerLeft,
        child: _StatusPill(
          status: _maintenanceStatusLabel(_maintenanceStatus(log)),
        ),
      ),
      _InspectionFact('Property number', log['property_number']),
      _InspectionFact('Reported problem', log['fault_type']),
      _InspectionFact('Scheduled date', log['maintenance_date']),
      _InspectionFact(
        'Location',
        log['current_location'] ?? log['location_name'],
      ),
      _InspectionFact('Technician', log['technician_name']),
      if (_maintenanceClosed(log)) ...[
        _InspectionFact('Completed', log['resolved_at']),
        _InspectionFact(
          'Resulting condition',
          log['resulting_condition_label'],
        ),
        _InspectionFact('Work performed', log['work_done']),
        _InspectionFact('Repair cost', log['repair_cost']),
        _InspectionFact('Follow-up date', log['follow_up_maintenance_date']),
      ],
      if (_inspectionText(log['remarks'], '').isNotEmpty)
        _InspectionFact('Remarks', log['remarks']),
    ],
  );
}

class ResolveMaintenanceScreen extends StatefulWidget {
  const ResolveMaintenanceScreen({super.key, required this.log, this.api});
  final Map<String, dynamic> log;
  final ApiService? api;
  @override
  State<ResolveMaintenanceScreen> createState() =>
      _ResolveMaintenanceScreenState();
}

class _ResolveMaintenanceScreenState extends State<ResolveMaintenanceScreen> {
  late final ApiService _api = widget.api ?? ApiService();
  final _form = GlobalKey<FormState>();
  final _work = TextEditingController();
  final _cost = TextEditingController();
  final _remarks = TextEditingController();
  String _date = _todayDateString();
  String _followUp = '';
  String _outcome = 'resolved';
  int? _condition;
  bool _saving = false;
  String _error = '';
  static const _conditions = {
    1: 'New',
    2: 'Good',
    3: 'Fair',
    4: 'Poor',
    5: 'Unserviceable',
  };

  @override
  void dispose() {
    _work.dispose();
    _cost.dispose();
    _remarks.dispose();
    if (widget.api == null) _api.close();
    super.dispose();
  }

  Future<void> _pickDate(bool followUp) async {
    final today = DateUtils.dateOnly(DateTime.now());
    final earliest =
        [
              DateTime(2020),
              DateTime.tryParse(
                '${widget.log['created_at'] ?? ''}'.split(' ').first,
              ),
              DateTime.tryParse(
                '${widget.log['maintenance_date'] ?? ''}'.split(' ').first,
              ),
            ]
            .whereType<DateTime>()
            .where((date) => !date.isAfter(today))
            .reduce((a, b) => a.isAfter(b) ? a : b);
    final first = followUp ? DateTime.parse(_date) : earliest;
    final last = followUp ? today.add(const Duration(days: 3650)) : today;
    var initial = DateTime.tryParse(followUp ? _followUp : _date) ?? first;
    if (initial.isBefore(first)) initial = first;
    if (initial.isAfter(last)) initial = last;
    final picked = await showDatePicker(
      context: context,
      initialDate: initial,
      firstDate: first,
      lastDate: last,
    );
    if (picked != null && mounted) {
      setState(() {
        if (followUp) {
          _followUp = _dateString(picked);
        } else {
          _date = _dateString(picked);
        }
      });
    }
  }

  Future<void> _review() async {
    if (_saving || !_form.currentState!.validate()) return;
    if (_followUp.isNotEmpty && _followUp.compareTo(_date) < 0) {
      setState(
        () => _error = 'Follow-up date cannot be before the completion date.',
      );
      return;
    }
    setState(() {
      _saving = true;
      _error = '';
    });
    final result = {
      ...widget.log,
      'maintenance_status': _outcome,
      'work_done': _work.text.trim(),
      'resulting_condition_rate_id': _condition,
      'resulting_condition_label': _conditions[_condition],
      'resolved_at': _date,
      'repair_cost': double.tryParse(_cost.text.trim()) ?? 0,
      'follow_up_maintenance_date': _followUp,
      'remarks': _remarks.text.trim(),
    };
    try {
      final confirmed = await showDialog<bool>(
        context: context,
        builder: (context) => AlertDialog(
          title: const Text('Review maintenance outcome'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                _InspectionFact('Asset', widget.log['asset_name']),
                _InspectionFact('Outcome', _maintenanceStatusLabel(_outcome)),
                _InspectionFact('Resulting condition', _conditions[_condition]),
                _InspectionFact('Work performed', result['work_done']),
                _InspectionFact('Completed', _date),
                _InspectionFact('Repair cost', result['repair_cost']),
                if (_followUp.isNotEmpty)
                  _InspectionFact('Follow-up date', _followUp),
                if (_remarks.text.trim().isNotEmpty)
                  _InspectionFact('Remarks', result['remarks']),
                if (_outcome == 'beyond_repair')
                  const Padding(
                    padding: EdgeInsets.only(top: 12),
                    child: Text(
                      'This assessment will be sent for further review.',
                    ),
                  ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: const Text('Back to editing'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(context, true),
              child: const Text('Submit outcome'),
            ),
          ],
        ),
      );
      if (confirmed != true || !mounted) return;
      await _api.resolveMaintenanceLog(
        maintenanceLogId: _intValue(widget.log['maintenance_log_id']),
        workDone: result['work_done'] as String,
        resultingConditionRateId: _condition!,
        dateResolved: _date,
        repairCost: (result['repair_cost'] as num).toDouble(),
        maintenanceStatus: _outcome,
        followUpMaintenanceDate: _followUp,
        remarks: result['remarks'] as String,
      );
      if (mounted) Navigator.of(context).pop(result);
    } catch (error) {
      if (mounted) {
        setState(
          () => _error = error is ApiException
              ? error.message
              : 'Unable to save the outcome. Your entries are still here; please retry.',
        );
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) => _InventoryPage(
    child: Scaffold(
      appBar: AppBar(title: const Text('Record maintenance outcome')),
      body: Form(
        key: _form,
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                _InspectionHeading(
                  _inspectionText(
                    widget.log['asset_name'],
                    'Maintenance asset',
                  ),
                ),
                Text(_inspectionText(widget.log['property_number'])),
                const _InspectionHeading('1. Record work performed'),
                TextFormField(
                  controller: _work,
                  enabled: !_saving,
                  minLines: 3,
                  maxLines: 6,
                  maxLength: 1000,
                  decoration: const InputDecoration(
                    errorMaxLines: 3,
                    labelText: 'Work performed',
                    hintText: 'Describe the checks, repairs, and results.',
                  ),
                  validator: (value) => (value ?? '').trim().isEmpty
                      ? 'Describe the work performed.'
                      : null,
                ),
                const _InspectionHeading('2. Record the outcome'),
                DropdownButtonFormField<String>(
                  initialValue: _outcome,
                  isExpanded: true,
                  decoration: const InputDecoration(
                    errorMaxLines: 3,
                    labelText: 'Maintenance outcome',
                  ),
                  items: const [
                    DropdownMenuItem(
                      value: 'resolved',
                      child: Text('Resolved'),
                    ),
                    DropdownMenuItem(
                      value: 'beyond_repair',
                      child: Text('Beyond Repair'),
                    ),
                  ],
                  onChanged: _saving
                      ? null
                      : (value) => setState(() => _outcome = value!),
                ),
                const SizedBox(height: 16),
                DropdownButtonFormField<int>(
                  initialValue: _condition,
                  isExpanded: true,
                  decoration: const InputDecoration(
                    errorMaxLines: 3,
                    labelText: 'Resulting asset condition',
                  ),
                  items: _conditions.entries
                      .map(
                        (entry) => DropdownMenuItem(
                          value: entry.key,
                          child: Text(entry.value),
                        ),
                      )
                      .toList(),
                  onChanged: _saving
                      ? null
                      : (value) => setState(() => _condition = value),
                  validator: (value) => value == null
                      ? 'Select the resulting condition.'
                      : _outcome == 'beyond_repair' && value != 5
                      ? 'Beyond Repair requires Unserviceable.'
                      : null,
                ),
                const SizedBox(height: 12),
                const Text(
                  'Resolved describes the completed maintenance work. Record the asset’s actual condition separately.',
                ),
                const SizedBox(height: 16),
                TextFormField(
                  controller: _cost,
                  enabled: !_saving,
                  keyboardType: const TextInputType.numberWithOptions(
                    decimal: true,
                  ),
                  decoration: const InputDecoration(
                    errorMaxLines: 3,
                    labelText: 'Repair cost',
                    helperText: 'Optional; leave blank for zero.',
                  ),
                  validator: (value) {
                    final text = (value ?? '').trim();
                    final amount = double.tryParse(text);
                    return text.isNotEmpty &&
                            (amount == null || !amount.isFinite || amount < 0)
                        ? 'Enter a valid non-negative amount.'
                        : null;
                  },
                ),
                const SizedBox(height: 12),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Completion date'),
                  subtitle: Text(_date),
                  trailing: const Icon(Icons.calendar_month),
                  onTap: _saving ? null : () => _pickDate(false),
                ),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Follow-up date'),
                  subtitle: Text(_followUp.isEmpty ? 'Optional' : _followUp),
                  trailing: const Icon(Icons.event_repeat),
                  onTap: _saving ? null : () => _pickDate(true),
                ),
                if (_followUp.isNotEmpty)
                  TextButton(
                    onPressed: _saving
                        ? null
                        : () => setState(() => _followUp = ''),
                    child: const Text('Clear follow-up date'),
                  ),
                const SizedBox(height: 12),
                TextFormField(
                  controller: _remarks,
                  enabled: !_saving,
                  minLines: 2,
                  maxLines: 5,
                  maxLength: 1000,
                  decoration: const InputDecoration(
                    errorMaxLines: 3,
                    labelText: 'Remarks',
                    hintText:
                        'Explain any limitations or further action needed.',
                  ),
                  validator: (value) =>
                      (_outcome == 'beyond_repair' || _condition == 5) &&
                          (value ?? '').trim().isEmpty
                      ? 'Explain why the asset is unserviceable.'
                      : null,
                ),
                const _InspectionHeading('3. Review and submit'),
                if (_error.isNotEmpty) ...[
                  _MessageBox(message: _error, danger: true),
                  const SizedBox(height: 14),
                ],
                FilledButton.icon(
                  onPressed: _saving ? null : _review,
                  icon: const Icon(Icons.fact_check_outlined),
                  label: Text(_saving ? 'Please wait…' : 'Review outcome'),
                ),
              ],
            ),
          ],
        ),
      ),
    ),
  );
}
