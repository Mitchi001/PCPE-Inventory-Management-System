<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('lifecycle:refresh', function () {
    $service = app(\App\Services\LifecycleAssessment::class);
    if (!$service->table()) {
        $this->error('Lifecycle snapshot storage is missing. Run the lifecycle snapshot migration.');
        return 1;
    }
    $result = $service->refresh();
    $this->info("Evaluated {$result['evaluated']} assets; updated {$result['changed']} snapshots.");
})->purpose('Refresh asset lifecycle assessments from current records');

\Illuminate\Support\Facades\Schedule::command('lifecycle:refresh')->dailyAt('00:10')->withoutOverlapping();

Artisan::command('database:relationships {--apply : Apply after taking a verified backup} {--json : Output the complete audit and SQL plan}', function () {
    $service = new \App\Services\DatabaseRelationships(\Illuminate\Support\Facades\DB::connection());
    try {
        $result = $this->option('apply') ? $service->apply() : $service->plan();
        if ($this->option('json')) {
            $this->line(json_encode($result, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR));
        } else {
            $this->info('Database: '.$result['database']);
            $this->line(count($result['relationships']).' relationships checked; '.count($result['changes']).' changes '.($this->option('apply') ? 'applied' : 'planned').'.');
            foreach ($result['errors'] as $error) $this->error($error);
            if (!$this->option('apply') && !$result['errors']) $this->comment('Read-only audit. Back up and test on a copy before using --apply.');
        }
        return $result['errors'] ? 1 : 0;
    } catch (\Throwable $error) {
        $this->error($error->getMessage());
        return 1;
    }
})->purpose('Audit or finalize the reviewed inventory database relationships');
