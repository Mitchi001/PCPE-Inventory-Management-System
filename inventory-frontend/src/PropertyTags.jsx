import PageTitleCard from './PageTitleCard';
import { useEffect, useMemo, useState } from 'react';
import { LARAVEL_API_URLS, getCachedApi } from './api';

const CAMPUS_NAME = 'BISU - Candijay Campus';
const CAMPUS_ADDRESS = 'Candijay, Bohol';

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const formatCurrencyPhp = (value) => {
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) return '-';

  return `P${numericValue.toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;
};

const formatDateShort = (value) => {
  if (!value) return '-';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toLocaleDateString('en-CA');
};

const getAssetDisplayName = (item) => item.article_name || item.asset_name || 'Unnamed Asset';

const getClassificationName = (item) =>
  item.classification_name || item.category_name || 'Unclassified';

const getLocationLabel = (item) => {
  const parts = [item.department_name, item.office_name].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : 'Not assigned';
};

const getPropertyTagHolder = (item) => {
  if (String(item?.status_id) !== '2') return '-';

  return (
    item.current_holder_name
    || item.issued_to
    || item.assigned_to_name
    || item.end_user_name
    || '-'
  );
};

const getPropertyTagCondition = (item) =>
  item.condition_label || item.recorded_condition_label || getStatusMeta(item.status_id).label;

const getPropertyTagInventoryDate = (item) =>
  formatDateShort(item.inventory_date || item.last_inventory_date || item.physical_count_date);

const getPropertyTagInventoryBy = (item) =>
  item.inventory_by_name || item.counted_by_name || item.verified_by_name || '-';

const getStatusMeta = (statusId) => {
  if (String(statusId) === '2') return { label: 'Issued', className: 'badge-issued' };
  if (String(statusId) === '4') return { label: 'Maintenance', className: 'badge-maintenance' };
  return { label: 'In Stock', className: 'badge-stock' };
};

const getTagStatusMeta = (item) => {
  const registrationStatus = String(item?.registration_status || '').toLowerCase();
  if (registrationStatus === 'ready for tagging') {
    return { label: 'Ready for Tagging', className: 'badge-pending-registration' };
  }

  return getStatusMeta(item?.status_id);
};

const getTagSortRank = (item) => {
  const registrationStatus = String(item?.registration_status || '').toLowerCase();
  if (registrationStatus === 'ready for tagging') return 0;
  if (String(item?.status_id) === '2') return 2;
  if (String(item?.status_id) === '4') return 3;
  return 1;
};

const createQrUrl = (item, size = 220) => {
  const qrValue = item?.qr_code_string || item?.property_number || '';
  return qrValue
    ? `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(qrValue)}`
    : '';
};

const buildPrintDocument = (assets) => {
  const cardsMarkup = assets
    .map((asset) => {
      const qrUrl = createQrUrl(asset, 200);

      return `
        <article class="print-property-tag">
          <header class="print-property-tag-header">
            <div>
              <strong>B I S U</strong>
              <span>${escapeHtml(CAMPUS_NAME.replace('BISU - ', ''))}, Bohol</span>
            </div>
            <div class="print-property-tag-qr">
              ${qrUrl ? `<img src="${qrUrl}" alt="QR code for ${escapeHtml(asset.property_number || getAssetDisplayName(asset))}" />` : '<div class="print-property-tag-qr-fallback">No QR code</div>'}
              <span>Scan to verify</span>
            </div>
          </header>

          <dl class="print-property-tag-grid">
            <div class="print-property-tag-row line"><dt>Classification:</dt><dd>${escapeHtml(getClassificationName(asset))}</dd></div>
            <div class="print-property-tag-row line"><dt>Property Number:</dt><dd>${escapeHtml(asset.property_number || '-')}</dd></div>
            <div class="print-property-tag-row line"><dt>Serial Number:</dt><dd>${escapeHtml(asset.serial_number || asset.serial_no || '-')}</dd></div>
            <div class="print-property-tag-row article">
              <dt>Article and Description:</dt>
              <dd>
                <strong>${escapeHtml(getAssetDisplayName(asset))}</strong>
                ${asset.description && asset.description !== getAssetDisplayName(asset) ? `<span>${escapeHtml(asset.description)}</span>` : ''}
              </dd>
            </div>
            <div class="print-property-tag-row split">
              <div><dt>Date Acquired:</dt><dd>${escapeHtml(formatDateShort(asset.date_acquired))}</dd></div>
              <div><dt>AMOUNT:</dt><dd>${escapeHtml(formatCurrencyPhp(asset.asset_value))}</dd></div>
            </div>
            <div class="print-property-tag-row split assignment">
              <div><dt>M.R. To:</dt><dd>${escapeHtml(getPropertyTagHolder(asset))}</dd></div>
              <div><dt>Location:</dt><dd>${escapeHtml(getLocationLabel(asset))}</dd></div>
            </div>
            <div class="print-property-tag-row split">
              <div><dt>Inventory Date:</dt><dd>${escapeHtml(getPropertyTagInventoryDate(asset))}</dd></div>
              <div><dt>By:</dt><dd>${escapeHtml(getPropertyTagInventoryBy(asset))}</dd></div>
            </div>
            <div class="print-property-tag-row condition"><dt>Condition :</dt><dd>${escapeHtml(getPropertyTagCondition(asset))}</dd></div>
          </dl>

          <footer class="print-property-tag-footer">PLEASE DO NOT REMOVE</footer>
        </article>
      `;
    })
    .join('');

  return `<!DOCTYPE html>
  <html lang="en">
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <title>Property Tags</title>
      <style>
        @page {
          size: A4 portrait;
          margin: 12mm;
        }

        * {
          box-sizing: border-box;
        }

        body {
          margin: 0;
          font-family: "Segoe UI", Tahoma, Geneva, Verdana, sans-serif;
          color: #0f172a;
          background: #ffffff;
        }

        .print-sheet {
          width: 100%;
        }

        .print-sheet-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 5mm;
        }

        .print-property-tag {
          overflow: hidden;
          border: 0.55mm solid #1f4f8a;
          border-radius: 1mm;
          break-inside: avoid;
          font-family: Arial, "Segoe UI", sans-serif;
          background: #ffffff;
        }

        .print-property-tag-header {
          min-height: 25mm;
          display: grid;
          grid-template-columns: 57% 43%;
          text-align: center;
          border-bottom: 0.55mm solid #1f4f8a;
          padding: 0;
        }

        .print-property-tag-header > div:first-child {
          display: flex;
          min-width: 0;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 2.2mm 3mm 2mm;
        }

        .print-property-tag-header strong {
          display: block;
          color: #1e73ad;
          font-size: 5.2mm;
          font-weight: 800;
          letter-spacing: 2.1mm;
          line-height: 1;
        }

        .print-property-tag-header span {
          display: block;
          margin-top: 1.6mm;
          color: #1e73ad;
          font-size: 3.15mm;
          font-weight: 700;
          line-height: 1.1;
        }

        .print-property-tag-qr {
          display: flex;
          min-width: 0;
          align-items: center;
          justify-content: center;
          flex-direction: column;
          border-left: 0.55mm solid #1f4f8a;
          padding: 1.6mm 2mm;
          text-align: center;
        }

        .print-property-tag-qr img,
        .print-property-tag-qr-fallback {
          width: 21mm;
          height: 21mm;
          border: 0.25mm solid #1f4f8a;
          background: #ffffff;
          object-fit: contain;
        }

        .print-property-tag-qr-fallback {
          display: flex;
          align-items: center;
          justify-content: center;
          color: #64748b;
          font-size: 2mm;
        }

        .print-property-tag-qr span {
          display: block;
          margin-top: 0.5mm;
          color: #64748b;
          font-size: 1.65mm;
          font-weight: 500;
        }

        .print-property-tag-grid {
          margin: 0;
          display: grid;
        }

        .print-property-tag-row {
          display: grid;
          min-height: 7mm;
          border-bottom: 0.3mm solid #1f4f8a;
        }

        .print-property-tag-row dt {
          margin: 0;
          padding: 1.2mm 1.6mm;
          color: #1e73ad;
          font-size: 2.7mm;
          font-weight: 700;
          font-style: italic;
          line-height: 1.12;
        }

        .print-property-tag-row dd {
          margin: 0;
          padding: 1.2mm 1.9mm;
          color: #111827;
          font-size: 2.7mm;
          font-weight: 700;
          line-height: 1.12;
          overflow-wrap: anywhere;
        }

        .print-property-tag-row.line {
          grid-template-columns: 56% 44%;
          align-items: center;
        }

        .print-property-tag-row.line dt {
          border-right: 0.3mm solid #1f4f8a;
        }

        .print-property-tag-row.article {
          min-height: 24mm;
          grid-template-columns: 1fr;
          align-content: start;
        }

        .print-property-tag-row.article dt {
          padding-bottom: 0.7mm;
        }

        .print-property-tag-row.article dd {
          padding-top: 0;
          font-size: 3mm;
        }

        .print-property-tag-row.article dd strong,
        .print-property-tag-row.article dd span {
          display: block;
        }

        .print-property-tag-row.article dd span {
          margin-top: 0.8mm;
          font-size: 2.45mm;
          font-weight: 600;
        }

        .print-property-tag-row.split {
          grid-template-columns: 1fr 1fr;
          min-height: 7.8mm;
        }

        .print-property-tag-row.split > div {
          display: flex;
          min-width: 0;
          align-items: baseline;
        }

        .print-property-tag-row.split > div + div {
          border-left: 0.3mm solid #1f4f8a;
        }

        .print-property-tag-row.split dt {
          flex: 0 0 auto;
          white-space: nowrap;
        }

        .print-property-tag-row.split dd {
          min-width: 0;
          padding-left: 0;
        }

        .print-property-tag-row.condition {
          grid-template-columns: auto minmax(0, 1fr);
          align-items: baseline;
          min-height: 7.8mm;
        }

        .print-property-tag-row.condition dd {
          padding-left: 0;
        }

        .print-property-tag-footer {
          padding: 2.2mm 3mm 2.4mm;
          color: #1e73ad;
          font-size: 4.4mm;
          font-weight: 800;
          letter-spacing: 0.45mm;
          line-height: 1;
          text-align: center;
        }

        @media print {
          html, body {
            width: 100%;
          }
        }
      </style>
    </head>
    <body>
      <main class="print-sheet">
        <section class="print-sheet-grid">
          ${cardsMarkup}
        </section>
      </main>
      <script>
        (function () {
          const finalizePrint = () => window.setTimeout(() => window.print(), 250);
          const images = Array.from(document.images);

          if (images.length === 0) {
            window.addEventListener('load', finalizePrint, { once: true });
          } else {
            let remaining = images.length;
            const done = () => {
              remaining -= 1;
              if (remaining <= 0) {
                finalizePrint();
              }
            };

            images.forEach((image) => {
              if (image.complete) {
                done();
                return;
              }

              image.addEventListener('load', done, { once: true });
              image.addEventListener('error', done, { once: true });
            });
          }

          window.addEventListener('afterprint', () => window.close());
        })();
      </script>
    </body>
  </html>`;
};

const PropertyTags = ({ targetAssetId = '', targetKey = 0 }) => {
  const [assets, setAssets] = useState([]);
  const [classifications, setClassifications] = useState([]);
  const [offices, setOffices] = useState([]);
  const [searchText, setSearchText] = useState('');
  const [classificationFilter, setClassificationFilter] = useState('');
  const [officeFilter, setOfficeFilter] = useState('');
  const [selectedAssetIds, setSelectedAssetIds] = useState([]);
  const [previewAssetId, setPreviewAssetId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    const fetchData = async () => {
      setLoading(true);
      setError('');

      try {
        const res = await getCachedApi(LARAVEL_API_URLS.assets, { withCredentials: true });
        if (!active) return;

        const registeredAssets = Array.isArray(res.data?.assets) ? res.data.assets : [];
        const readyForTaggingAssets = (Array.isArray(res.data?.registration_assets) ? res.data.registration_assets : [])
          .filter((item) => String(item.registration_status || '').toLowerCase() === 'ready for tagging');
        const tagAssets = [...registeredAssets, ...readyForTaggingAssets].reduce((map, item) => {
          map.set(String(item.asset_id), item);
          return map;
        }, new Map());

        setAssets(Array.from(tagAssets.values()));
        setClassifications(res.data?.classifications || res.data?.categories || []);
        setOffices(res.data?.offices || []);
      } catch (fetchError) {
        if (!active) return;
        setError(fetchError?.response?.data?.message || 'Unable to load assets for property tags.');
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    fetchData();

    return () => {
      active = false;
    };
  }, []);

  const filteredAssets = useMemo(() => {
    const searchValue = searchText.trim().toLowerCase();

    return assets.filter((item) => {
      const matchesClassification = classificationFilter
        ? String(item.classification_id || item.category_id) === String(classificationFilter)
        : true;
      const matchesOffice = officeFilter
        ? String(item.office_id || '') === String(officeFilter)
        : true;

      if (!matchesClassification || !matchesOffice) return false;
      if (!searchValue) return true;

      const searchableText = [
        getAssetDisplayName(item),
        item.property_number,
        item.serial_number,
        item.description,
        item.office_name,
        item.department_name,
        getClassificationName(item)
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return searchableText.includes(searchValue);
    }).sort((a, b) => {
      const rankDifference = getTagSortRank(a) - getTagSortRank(b);
      if (rankDifference !== 0) return rankDifference;
      return String(a.property_number || '').localeCompare(String(b.property_number || ''), undefined, {
        numeric: true,
        sensitivity: 'base'
      });
    });
  }, [assets, classificationFilter, officeFilter, searchText]);

  const selectedAssetIdSet = useMemo(() => new Set(selectedAssetIds.map((id) => String(id))), [selectedAssetIds]);

  const selectedAssets = useMemo(
    () => assets.filter((item) => selectedAssetIdSet.has(String(item.asset_id))),
    [assets, selectedAssetIdSet]
  );

  const previewAsset = useMemo(
    () => assets.find((item) => String(item.asset_id) === String(previewAssetId)) || null,
    [assets, previewAssetId]
  );

  useEffect(() => {
    if (!previewAssetId) return;

    const exists = assets.some((item) => String(item.asset_id) === String(previewAssetId));
    if (!exists) {
      setPreviewAssetId(null);
    }
  }, [assets, previewAssetId]);

  useEffect(() => {
    setSelectedAssetIds((prev) =>
      prev.filter((id) => assets.some((item) => String(item.asset_id) === String(id)))
    );
  }, [assets]);

  useEffect(() => {
    if (!targetAssetId) return;
    const targetExists = assets.some((item) => String(item.asset_id) === String(targetAssetId));
    if (!targetExists) return;

    setSearchText('');
    setClassificationFilter('');
    setOfficeFilter('');
    setPreviewAssetId(targetAssetId);
    setSelectedAssetIds((prev) => (
      prev.some((id) => String(id) === String(targetAssetId))
        ? prev
        : [...prev, targetAssetId]
    ));
  }, [assets, targetAssetId, targetKey]);

  const toggleAssetSelection = (assetId) => {
    setSelectedAssetIds((prev) =>
      prev.some((id) => String(id) === String(assetId))
        ? prev.filter((id) => String(id) !== String(assetId))
        : [...prev, assetId]
    );
  };

  const handleSelectAll = () => {
    const filteredIds = filteredAssets.map((item) => item.asset_id);
    setSelectedAssetIds((prev) => Array.from(new Set([...prev, ...filteredIds])));
  };

  const handleClearSelection = () => {
    setSelectedAssetIds([]);
  };

  const handlePrint = () => {
    if (selectedAssets.length === 0) return;

    const printWindow = window.open('', '_blank', 'width=1280,height=900');
    if (!printWindow) {
      window.alert('Please allow pop-ups to print property tags.');
      return;
    }

    printWindow.document.open();
    printWindow.document.write(buildPrintDocument(selectedAssets));
    printWindow.document.close();
    printWindow.focus();
  };

  const togglePreviewAsset = (assetId) => {
    setPreviewAssetId((prev) => (String(prev) === String(assetId) ? null : assetId));
  };

  return (
    <div className="property-tags-page">
      <PageTitleCard className="page-header-row property-tags-page-header">
        <div>
          <h2 className="page-title"><i className="fas fa-tags"></i> Property Tag Generator</h2>
          <p className="report-subtitle">Generate and print QR-coded property sticker labels.</p>
        </div>
      </PageTitleCard>

      <div className="property-tags-toolbar">
        <div className="property-tags-selection-summary">
          <i className="fas fa-tags"></i>
          <strong>{selectedAssetIds.length} of {assets.length} selected</strong>
        </div>

        <div className="property-tags-toolbar-actions">
          <button type="button" className="property-tags-select-btn" onClick={handleSelectAll} disabled={filteredAssets.length === 0}>
            <i className="fas fa-check-square"></i> Select All
          </button>
          <button type="button" className="property-tags-clear-btn" onClick={handleClearSelection} disabled={selectedAssetIds.length === 0}>
            <i className="far fa-square"></i> Clear
          </button>
        </div>

        <div className="property-tags-filter-group">
          <label className="property-tags-search-field">
            <i className="fas fa-search"></i>
            <input
              type="text"
              placeholder="Search assets..."
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
            />
          </label>

          <label className="property-tags-filter-field">
            <i className="fas fa-filter"></i>
            <select
              value={classificationFilter}
              onChange={(event) => setClassificationFilter(event.target.value)}
            >
              <option value="">All Categories</option>
              {classifications.map((row) => (
                <option key={row.classification_id || row.category_id} value={row.classification_id || row.category_id}>
                  {row.classification_name || row.category_name}
                </option>
              ))}
            </select>
          </label>

          <label className="property-tags-filter-field">
            <i className="fas fa-building"></i>
            <select
              value={officeFilter}
              onChange={(event) => setOfficeFilter(event.target.value)}
            >
              <option value="">All Offices</option>
              {offices.map((row) => (
                <option key={row.office_id} value={row.office_id}>
                  {row.office_name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <button
          type="button"
          className="property-tags-print-btn"
          onClick={handlePrint}
          disabled={selectedAssets.length === 0}
        >
          <i className="fas fa-print"></i> Print Selected Tags ({selectedAssets.length})
        </button>
      </div>

      <div className={`property-tags-layout ${previewAsset ? 'has-preview' : ''}`}>
        <section className="property-tags-list-panel">
          <div className="property-tags-panel-head">
            Click an asset to preview its tag. Check the box to include it in the print batch.
          </div>

          <div className="property-tags-list">
            {loading ? (
              <div className="property-tags-empty-state">
                <i className="fas fa-spinner fa-spin"></i>
                <h3>Loading property-tag assets</h3>
                <p>Please wait while we prepare the tag list.</p>
              </div>
            ) : error ? (
              <div className="property-tags-empty-state error">
                <i className="fas fa-exclamation-circle"></i>
                <h3>Unable to load property tags</h3>
                <p>{error}</p>
              </div>
            ) : filteredAssets.length === 0 ? (
              <div className="property-tags-empty-state">
                <i className="fas fa-search"></i>
                <h3>No assets found</h3>
                <p>Try changing the search keyword or category filter.</p>
              </div>
            ) : (
              filteredAssets.map((asset) => {
                const statusMeta = getTagStatusMeta(asset);
                const isSelected = selectedAssetIdSet.has(String(asset.asset_id));
                const isActive = String(previewAssetId) === String(asset.asset_id);

                return (
                  <div
                    key={asset.asset_id}
                    className={`property-tag-row ${isActive ? 'active' : ''}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => togglePreviewAsset(asset.asset_id)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        togglePreviewAsset(asset.asset_id);
                      }
                    }}
                  >
                    <label
                      className="property-tag-row-check"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleAssetSelection(asset.asset_id)}
                      />
                    </label>

                    <div className="property-tag-row-icon">
                      <i className="fas fa-tag"></i>
                    </div>

                    <div className="property-tag-row-main">
                      <strong>{getAssetDisplayName(asset)}</strong>
                      <span>{asset.property_number || '-'} · {getClassificationName(asset)}</span>
                    </div>

                    <span className={`badge ${statusMeta.className}`}>{statusMeta.label}</span>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {previewAsset && (
          <aside className="property-tags-preview-panel">
            <div className="property-tags-preview-head">
              <div>
                <h3>Tag Preview</h3>
                <span className={`badge ${getTagStatusMeta(previewAsset).className}`}>
                  {getTagStatusMeta(previewAsset).label}
                </span>
              </div>

              <label className="property-tags-preview-select">
                <input
                  type="checkbox"
                  checked={selectedAssetIdSet.has(String(previewAsset.asset_id))}
                  onChange={() => toggleAssetSelection(previewAsset.asset_id)}
                />
                <span>Select</span>
              </label>
            </div>

            <div className="property-tags-details-card">
              <div className="property-tags-details-header">
                <div>
                  <strong>B I S U</strong>
                  <span>{CAMPUS_NAME.replace('BISU - ', '')}, Bohol</span>
                </div>

                <div className="property-tags-details-qr">
                  {createQrUrl(previewAsset, 180) ? (
                    <img
                      src={createQrUrl(previewAsset, 180)}
                      alt={`QR code for ${previewAsset.property_number || getAssetDisplayName(previewAsset)}`}
                    />
                  ) : (
                    <div className="property-tags-details-qr-fallback">No QR code</div>
                  )}
                  <span>Scan to verify</span>
                </div>
              </div>

              <dl className="property-tags-details-grid">
                <div className="property-tags-detail-row line">
                  <dt>Classification:</dt>
                  <dd>{getClassificationName(previewAsset)}</dd>
                </div>
                <div className="property-tags-detail-row line">
                  <dt>Property Number:</dt>
                  <dd>{previewAsset.property_number || '-'}</dd>
                </div>
                <div className="property-tags-detail-row line">
                  <dt>Serial Number:</dt>
                  <dd>{previewAsset.serial_number || previewAsset.serial_no || '-'}</dd>
                </div>
                <div className="property-tags-detail-row article">
                  <dt>Article and Description:</dt>
                  <dd>
                    <strong>{getAssetDisplayName(previewAsset)}</strong>
                    {previewAsset.description && previewAsset.description !== getAssetDisplayName(previewAsset) ? (
                      <span>{previewAsset.description}</span>
                    ) : null}
                  </dd>
                </div>
                <div className="property-tags-detail-row split">
                  <div>
                    <dt>Date Acquired:</dt>
                    <dd>{formatDateShort(previewAsset.date_acquired)}</dd>
                  </div>
                  <div>
                    <dt>AMOUNT:</dt>
                    <dd>{formatCurrencyPhp(previewAsset.asset_value)}</dd>
                  </div>
                </div>
                <div className="property-tags-detail-row split assignment">
                  <div>
                    <dt>M.R. To:</dt>
                    <dd>{getPropertyTagHolder(previewAsset)}</dd>
                  </div>
                  <div>
                    <dt>Location:</dt>
                    <dd>{getLocationLabel(previewAsset)}</dd>
                  </div>
                </div>
                <div className="property-tags-detail-row split">
                  <div>
                    <dt>Inventory Date:</dt>
                    <dd>{getPropertyTagInventoryDate(previewAsset)}</dd>
                  </div>
                  <div>
                    <dt>By:</dt>
                    <dd>{getPropertyTagInventoryBy(previewAsset)}</dd>
                  </div>
                </div>
                <div className="property-tags-detail-row condition">
                  <dt>Condition :</dt>
                  <dd>{getPropertyTagCondition(previewAsset)}</dd>
                </div>
              </dl>

              <div className="property-tags-details-footer">PLEASE DO NOT REMOVE</div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};

export default PropertyTags;
