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

const createQrUrl = (item, size = 220) => {
  const qrValue = item?.qr_code_string || item?.property_number || '';
  return qrValue
    ? `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(qrValue)}`
    : '';
};

const PropertyTagCard = ({ asset, mode = 'preview' }) => {
  if (!asset) return null;

  const compact = mode !== 'preview';
  const qrUrl = createQrUrl(asset, compact ? 170 : 220);

  return (
    <article className={`property-tag-card ${compact ? 'compact' : 'preview'}`}>
      <div className="property-tag-card-head">
        <span>Government Property</span>
        <strong>{CAMPUS_NAME}</strong>
        <small>{CAMPUS_ADDRESS}</small>
      </div>

      <div className="property-tag-card-body">
        <div className="property-tag-card-copy">
          <h4>{getAssetDisplayName(asset)}</h4>
          <p>{asset.description || getClassificationName(asset)}</p>

          <dl className="property-tag-mini-details">
            <div>
              <dt>Prop. No.</dt>
              <dd>{asset.property_number || '-'}</dd>
            </div>
            <div>
              <dt>Serial No.</dt>
              <dd>{asset.serial_number || asset.serial_no || '-'}</dd>
            </div>
            <div>
              <dt>Acq. Date</dt>
              <dd>{formatDateShort(asset.date_acquired)}</dd>
            </div>
            <div>
              <dt>Value</dt>
              <dd>{formatCurrencyPhp(asset.asset_value)}</dd>
            </div>
            <div className="wide">
              <dt>Location</dt>
              <dd>{getLocationLabel(asset)}</dd>
            </div>
          </dl>
        </div>

        <div className="property-tag-qr-block">
          {qrUrl ? (
            <img
              src={qrUrl}
              alt={`QR code for ${asset.property_number || getAssetDisplayName(asset)}`}
              className="property-tag-qr-image"
            />
          ) : (
            <div className="property-tag-qr-fallback">No QR code</div>
          )}
          <span>Scan to verify</span>
        </div>
      </div>

      <div className="property-tag-card-foot">PCPE Inventory Management System</div>
    </article>
  );
};

const buildPrintDocument = (assets) => {
  const cardsMarkup = assets
    .map((asset) => {
      const qrUrl = createQrUrl(asset, 200);

      return `
        <article class="print-tag-card">
          <header class="print-tag-card-head">
            <span>GOVERNMENT PROPERTY</span>
            <strong>${escapeHtml(CAMPUS_NAME)}</strong>
            <small>${escapeHtml(CAMPUS_ADDRESS)}</small>
          </header>

          <section class="print-tag-card-body">
            <div class="print-tag-card-copy">
              <h3>${escapeHtml(getAssetDisplayName(asset))}</h3>
              <p>${escapeHtml(asset.description || getClassificationName(asset))}</p>

              <dl class="print-tag-details">
                <div><dt>Prop. No.</dt><dd>${escapeHtml(asset.property_number || '-')}</dd></div>
                <div><dt>Serial No.</dt><dd>${escapeHtml(asset.serial_number || asset.serial_no || '-')}</dd></div>
                <div><dt>Acq. Date</dt><dd>${escapeHtml(formatDateShort(asset.date_acquired))}</dd></div>
                <div><dt>Unit Value</dt><dd>${escapeHtml(formatCurrencyPhp(asset.asset_value))}</dd></div>
                <div class="wide"><dt>Location</dt><dd>${escapeHtml(getLocationLabel(asset))}</dd></div>
              </dl>
            </div>

            <div class="print-tag-qr">
              ${qrUrl ? `<img src="${qrUrl}" alt="QR code for ${escapeHtml(asset.property_number || getAssetDisplayName(asset))}" />` : '<div class="print-tag-qr-fallback">No QR code</div>'}
              <span>Scan to verify</span>
            </div>
          </section>

          <footer class="print-tag-card-foot">PCPE Inventory Management System</footer>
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
          gap: 4.5mm;
        }

        .print-tag-card {
          border: 2px dashed #b8bcc7;
          border-radius: 8px;
          padding: 3.2mm 3.8mm 2.8mm;
          break-inside: avoid;
          min-height: 52mm;
        }

        .print-tag-card-head {
          text-align: center;
          border-bottom: 1px solid #d7dce5;
          padding-bottom: 1.3mm;
        }

        .print-tag-card-head span,
        .print-tag-card-head small {
          display: block;
        }

        .print-tag-card-head span {
          font-size: 2.35mm;
          font-weight: 700;
          letter-spacing: 0.13em;
          text-transform: uppercase;
          color: #475569;
        }

        .print-tag-card-head strong {
          display: block;
          margin-top: 0.6mm;
          font-size: 3.75mm;
          font-weight: 800;
          color: #17345b;
        }

        .print-tag-card-head small {
          margin-top: 0.4mm;
          font-size: 2.2mm;
          color: #64748b;
        }

        .print-tag-card-body {
          display: grid;
          grid-template-columns: minmax(0, 1fr) 18.5mm;
          gap: 3.1mm;
          align-items: start;
          margin-top: 2.2mm;
        }

        .print-tag-card-copy h3 {
          margin: 0;
          font-size: 3.55mm;
          line-height: 1.08;
          color: #17345b;
        }

        .print-tag-card-copy p {
          margin: 0.65mm 0 0;
          min-height: 5.4mm;
          font-size: 2.05mm;
          line-height: 1.25;
          color: #64748b;
        }

        .print-tag-details {
          margin: 1.6mm 0 0;
          display: grid;
          grid-template-columns: 1fr;
          gap: 0.65mm;
        }

        .print-tag-details div {
          display: grid;
          grid-template-columns: 13mm minmax(0, 1fr);
          gap: 1.4mm;
          align-items: baseline;
        }

        .print-tag-details .wide {
          align-items: start;
        }

        .print-tag-details dt {
          font-size: 2.15mm;
          color: #64748b;
        }

        .print-tag-details dd {
          margin: 0;
          font-size: 2.55mm;
          font-weight: 700;
          color: #0f172a;
          word-break: break-word;
        }

        .print-tag-qr {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 0.85mm;
        }

        .print-tag-qr img,
        .print-tag-qr-fallback {
          width: 18.2mm;
          height: 18.2mm;
          border: 1px solid #c8d0dc;
          background: #fff;
          object-fit: contain;
          display: flex;
          align-items: center;
          justify-content: center;
          text-align: center;
          font-size: 2.1mm;
          color: #64748b;
        }

        .print-tag-qr span {
          font-size: 1.8mm;
          color: #64748b;
        }

        .print-tag-card-foot {
          margin-top: 1.9mm;
          padding-top: 1.3mm;
          border-top: 1px solid #e2e8f0;
          text-align: center;
          font-size: 1.95mm;
          color: #64748b;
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

const PropertyTags = () => {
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

        setAssets(Array.isArray(res.data?.assets) ? res.data.assets : []);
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
      <div className="page-header-row property-tags-page-header">
        <div>
          <h2 className="page-title"><i className="fas fa-tags"></i> Property Tag Generator</h2>
          <p className="report-subtitle">Generate and print QR-coded property sticker labels.</p>
        </div>
      </div>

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
                const statusMeta = getStatusMeta(asset.status_id);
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
              <h3>Tag Preview</h3>

              <label className="property-tags-preview-select">
                <input
                  type="checkbox"
                  checked={selectedAssetIdSet.has(String(previewAsset.asset_id))}
                  onChange={() => toggleAssetSelection(previewAsset.asset_id)}
                />
                <span>Select</span>
              </label>
            </div>

            <PropertyTagCard asset={previewAsset} />

            <div className="property-tags-details-card">
              <div className="property-tags-details-header">
                <strong>B I S U</strong>
                <span>{CAMPUS_NAME.replace('BISU - ', '')}, Bohol</span>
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
