<?php

namespace App\Services;

/** Reviewed Phase 1B-4F-B exceptions, never inferred from dates or absent snapshots. */
final class HistoricalIssuancePolicy
{
    public const DOCUMENT_IDS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18];

    public const NOTICE = 'Reconstructed from current records — not an original issuance-time snapshot or proof of signed acknowledgement.';

    public static function allowsTransientView(int $documentId): bool
    {
        return in_array($documentId, self::DOCUMENT_IDS, true);
    }
}
