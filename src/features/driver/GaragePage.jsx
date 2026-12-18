import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  DOC_TYPES,
  FUEL_TYPES,
  VEHICLE_COLORS,
  VEHICLE_TYPES,
  getDocumentEffectiveStatus,
  validateVehicleInput,
} from '../../utils/rideLogic';
import {
  archiveDriverVehicle,
  deleteDriverVehicle,
  getDriverVehicles,
  getLocalTodayISO,
  saveDriverVehicle,
  saveVehicleDocument,
  setDefaultDriverVehicle,
} from '../../utils/rideStorage';
import { playDeleteThud, playHoldTick, playToggleClick } from '../../utils/sfx';
import { useStorageSync } from '../../utils/useStorageSync';
import VehicleSvg from '../../components/graphics/VehicleSvg';
import ComfortChipsPicker from '../../components/ui/ComfortChipsPicker';
import EmptyState from '../../components/ui/EmptyState';
import HoldToDeleteButton from '../../components/ui/HoldToDeleteButton';
import PillButton from '../../components/ui/PillButton';
import SegmentedToggle from '../../components/ui/SegmentedToggle';
import Stepper from '../../components/ui/Stepper';

const VEHICLE_OPTIONS = VEHICLE_TYPES.map((t) => ({ value: t, label: t }));
const FUEL_OPTIONS = FUEL_TYPES.map((t) => ({ value: t, label: t }));
const MAX_DOC_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = ['application/pdf', 'image/png', 'image/jpeg'];

const EMPTY_FORM = {
  id: '',
  type: 'Sedan',
  color: VEHICLE_COLORS[0].name,
  model: '',
  registration: '',
  fuelType: 'Petrol',
  seats: 3,
  features: ['AC', 'No Smoking'],
};

function StatusBadge({ status }) {
  const tone =
    status === 'Verified'
      ? 'badge-status--ok'
      : status === 'Rejected' || status === 'Expired'
        ? 'badge-status--danger'
        : 'badge-status--warn';
  return <span className={`badge-status ${tone}`}>{status}</span>;
}

export default function GaragePage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const syncTick = useStorageSync();
  const today = getLocalTodayISO();

  const [loading, setLoading] = useState(true);
  const [vehicles, setVehicles] = useState([]);
  const [bayTab, setBayTab] = useState('active');
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [openDocsId, setOpenDocsId] = useState('');
  const [docErrors, setDocErrors] = useState({});

  function refreshVehicles() {
    if (!user?.id) {
      setVehicles([]);
      setLoading(false);
      return;
    }
    const list = getDriverVehicles(user.id, { includeArchived: true });
    setVehicles(list);
    setLoading(false);
    if (list.filter((v) => !v.archivedAt).length === 0) {
      setFormOpen(true);
    }
  }

  useEffect(() => {
    refreshVehicles();
  }, [user?.id, syncTick]);

  const activeVehicles = vehicles.filter((v) => !v.archivedAt);
  const archivedVehicles = vehicles.filter((v) => Boolean(v.archivedAt));
  const visibleVehicles =
    bayTab === 'active' ? activeVehicles : archivedVehicles;
  const isBike = form.type === 'Bike';

  function handleSubmit(e) {
    e.preventDefault();
    if (saving) return;

    const validation = validateVehicleInput(form, vehicles);
    if (!validation.valid) {
      setErrors(validation.errors);
      document
        .getElementById(
          validation.firstErrorField === 'registration'
            ? 'garage-reg'
            : 'garage-model'
        )
        ?.focus();
      return;
    }

    setSaving(true);
    setErrors({});
    const result = saveDriverVehicle(user?.id, form);
    setSaving(false);

    if (!result.ok) {
      setErrors(result.errors || { form: result.error });
      return;
    }

    playToggleClick();
    refreshVehicles();
    setBayTab('active');
    setForm(EMPTY_FORM);
    setFormOpen(false);
    showToast({
      message: form.id
        ? `${result.vehicle.model} updated.`
        : `${result.vehicle.model} parked in Garage.`,
      durationMs: 3500,
    });
  }

  function handleEdit(veh) {
    playToggleClick();
    setErrors({});
    setForm({
      id: veh.id,
      type: veh.type,
      color: veh.color || VEHICLE_COLORS[0].name,
      model: veh.model,
      registration: veh.registration,
      fuelType: veh.fuelType,
      seats: veh.seats,
      features: veh.features || [],
    });
    setFormOpen(true);
    setTimeout(() => document.getElementById('garage-model')?.focus(), 0);
  }

  function handleSetDefault(veh) {
    playToggleClick();
    if (setDefaultDriverVehicle(user?.id, veh.id)) {
      refreshVehicles();
      showToast({ message: `${veh.model} set as default.`, durationMs: 3000 });
    }
  }

  function handleArchiveToggle(veh, archive) {
    playToggleClick();
    if (archiveDriverVehicle(user?.id, veh.id, archive)) {
      refreshVehicles();
      showToast({
        message: archive
          ? `${veh.model} moved to Archived.`
          : `${veh.model} restored to active bays.`,
        durationMs: 3500,
      });
    }
  }

  function handleDelete(veh) {
    playDeleteThud();
    deleteDriverVehicle(user?.id, veh.id);
    refreshVehicles();
    if (form.id === veh.id) {
      setForm(EMPTY_FORM);
      setFormOpen(false);
    }
    showToast({ message: `${veh.model} permanently removed.`, durationMs: 3500 });
  }

  function handleDocUpload(veh, docKey, file) {
    if (!file) return;
    const errKey = `${veh.id}-${docKey}`;
    if (!ALLOWED_MIME.includes(file.type)) {
      setDocErrors((p) => ({
        ...p,
        [errKey]: 'Upload a PDF, PNG, or JPG file.',
      }));
      return;
    }
    if (file.size > MAX_DOC_BYTES) {
      setDocErrors((p) => ({
        ...p,
        [errKey]: 'File must be 5 MB or smaller.',
      }));
      return;
    }

    setDocErrors((p) => ({ ...p, [errKey]: undefined }));
    const existing = veh.documents?.[docKey] || {};
    const res = saveVehicleDocument(user?.id, veh.id, docKey, {
      ...existing,
      fileName: file.name,
      fileSize: file.size,
      mimeType: file.type,
      status: existing.expiresAt && existing.expiresAt < today ? 'Expired' : 'Pending',
      uploadedAt: new Date().toISOString(),
    });
    if (res.ok) {
      playToggleClick();
      refreshVehicles();
      showToast({ message: 'Document uploaded (Pending review).', durationMs: 3000 });
    }
  }

  function handleDocMetaChange(veh, docKey, patch) {
    const existing = veh.documents?.[docKey];
    if (!existing?.fileName) return;
    const nextDoc = { ...existing, ...patch };
    if (nextDoc.expiresAt && nextDoc.expiresAt < today) {
      nextDoc.status = 'Expired';
    }
    const res = saveVehicleDocument(user?.id, veh.id, docKey, nextDoc);
    if (res.ok) {
      playToggleClick();
      refreshVehicles();
    }
  }

  return (
    <div className="cockpit-stack">
      <div className="garage-toolbar">
        <div>
          <h2>Parking Bays</h2>
          <p className="results-sub">
            Verified vehicles can publish rides.
          </p>
        </div>

        <div className="garage-toolbar__actions">
          <div className="filter-pills" role="group" aria-label="Garage bay filter">
            <button
              type="button"
              aria-pressed={bayTab === 'active'}
              className={`filter-pill ${bayTab === 'active' ? 'is-active' : ''}`}
              onClick={() => setBayTab('active')}
            >
              Active ({activeVehicles.length})
            </button>
            <button
              type="button"
              aria-pressed={bayTab === 'archived'}
              className={`filter-pill ${bayTab === 'archived' ? 'is-active' : ''}`}
              onClick={() => setBayTab('archived')}
            >
              Archived ({archivedVehicles.length})
            </button>
          </div>

          <PillButton
            variant={formOpen ? 'ghost' : 'primary'}
            size="sm"
            onClick={() => {
              playToggleClick();
              if (formOpen) {
                setForm(EMPTY_FORM);
                setErrors({});
              }
              setFormOpen((open) => !open);
            }}
          >
            {formOpen ? 'Close Form' : '+ Add Vehicle'}
          </PillButton>
        </div>
      </div>

      {formOpen && (
        <section className="surface-card" aria-labelledby="garage-form-heading">
          <div className="section-heading section-heading--inline">
            <div>
              <h3 id="garage-form-heading">
                {form.id ? 'Edit Vehicle' : 'Park a New Vehicle'}
              </h3>
              <p>Standard Indian plates and BH series supported.</p>
            </div>
            <VehicleSvg vehicle={form.type} color={form.color} width={76} height={42} />
          </div>

          <form onSubmit={handleSubmit} noValidate>
            <div className="field-group">
              <span className="field-label" id="garage-veh-type">
                Vehicle Type
              </span>
              <SegmentedToggle
                ariaLabelledBy="garage-veh-type"
                options={VEHICLE_OPTIONS}
                value={form.type}
                onChange={(type) =>
                  setForm((prev) => ({
                    ...prev,
                    type,
                    seats: type === 'Bike' ? 1 : prev.seats,
                  }))
                }
              />
            </div>

            <div className="field-group">
              <span className="field-label">
                Colour: <strong>{form.color}</strong>
              </span>
              <div className="color-swatches" role="group" aria-label="Choose vehicle colour">
                {VEHICLE_COLORS.map((c) => {
                  const selected = form.color === c.name;
                  return (
                    <button
                      key={c.name}
                      type="button"
                      className={`color-swatch ${selected ? 'is-selected' : ''}`}
                      style={{ backgroundColor: c.hex }}
                      aria-label={c.name}
                      aria-pressed={selected}
                      title={c.name}
                      onClick={() => {
                        playToggleClick();
                        setForm((prev) => ({ ...prev, color: c.name }));
                      }}
                    />
                  );
                })}
              </div>
            </div>

            <div className="form-row-equal">
              <div className="field-group">
                <label className="field-label" htmlFor="garage-model">
                  Make &amp; Model
                </label>
                <input
                  id="garage-model"
                  name="model"
                  type="text"
                  autoComplete="off"
                  placeholder="e.g. Honda City…"
                  className="field-input"
                  value={form.model}
                  aria-invalid={Boolean(errors.model) || undefined}
                  aria-describedby={errors.model ? 'garage-model-err' : undefined}
                  onChange={(e) => {
                    setForm({ ...form, model: e.target.value });
                    setErrors((prev) => ({ ...prev, model: undefined }));
                  }}
                />
                {errors.model && (
                  <div id="garage-model-err" className="form-error" role="alert">
                    {errors.model}
                  </div>
                )}
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="garage-reg">
                  Number Plate (Standard or BH)
                </label>
                <input
                  id="garage-reg"
                  name="registration"
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="e.g. DL 01 AB 1234 or 22 BH 1234 AB…"
                  className="field-input"
                  value={form.registration}
                  aria-invalid={Boolean(errors.registration) || undefined}
                  aria-describedby={errors.registration ? 'garage-reg-err' : undefined}
                  onChange={(e) => {
                    setForm({ ...form, registration: e.target.value });
                    setErrors((prev) => ({ ...prev, registration: undefined }));
                  }}
                />
                {errors.registration && (
                  <div id="garage-reg-err" className="form-error" role="alert">
                    {errors.registration}
                  </div>
                )}
              </div>
            </div>

            <div className="form-row-equal">
              <div className="field-group">
                <span className="field-label" id="garage-fuel-type">
                  Fuel Type
                </span>
                <SegmentedToggle
                  ariaLabelledBy="garage-fuel-type"
                  options={FUEL_OPTIONS}
                  value={form.fuelType}
                  onChange={(fuelType) => setForm({ ...form, fuelType })}
                />
              </div>

              <Stepper
                id="garage-seats"
                label="Passenger Seats"
                value={form.seats}
                min={1}
                max={isBike ? 1 : 6}
                disabled={isBike}
                hint={isBike ? 'Bikes carry 1 passenger.' : 'Open passenger seats.'}
                onChange={(seats) => setForm({ ...form, seats })}
              />
            </div>

            <div className="field-group">
              <span className="field-label">Comfort Features</span>
              <ComfortChipsPicker
                selected={form.features}
                onChange={(features) => setForm({ ...form, features })}
                ariaLabel="Vehicle comfort features"
              />
            </div>

            {errors.form && (
              <div className="form-error" role="alert">
                {errors.form}
              </div>
            )}

            <div className="actions-row">
              <PillButton
                variant="ghost"
                onClick={() => {
                  setForm(EMPTY_FORM);
                  setErrors({});
                  setFormOpen(false);
                }}
              >
                Cancel
              </PillButton>
              <PillButton type="submit" variant="primary" loading={saving}>
                {form.id ? 'Save Vehicle' : 'Park Vehicle'}
              </PillButton>
            </div>
          </form>
        </section>
      )}

      {loading ? (
        <div className="surface-card" aria-busy="true">
          <p className="field-hint">Loading your garage bays…</p>
        </div>
      ) : visibleVehicles.length === 0 ? (
        <EmptyState
          title={
            bayTab === 'active'
              ? 'No active vehicles parked'
              : 'No archived vehicles'
          }
          description={
            bayTab === 'active'
              ? 'Add your car or bike to start tracking mileage, documents, and highway trips.'
              : 'Archived vehicles stay tucked away here until you restore them.'
          }
          actionLabel={bayTab === 'active' ? 'Add First Vehicle' : 'View Active Bays'}
          onAction={() => {
            if (bayTab === 'active') {
              setFormOpen(true);
            } else {
              setBayTab('active');
            }
          }}
        />
      ) : (
        <div className="bay-grid">
          {visibleVehicles.map((veh, idx) => {
            const docsOpen = openDocsId === veh.id;
            const verifiedDocs = DOC_TYPES.filter(
              (d) =>
                getDocumentEffectiveStatus(veh.documents?.[d.key], today) ===
                'Verified'
            ).length;
            const featuresPreview = (veh.features || []).slice(0, 3);
            const extraFeatures = Math.max(
              0,
              (veh.features || []).length - featuresPreview.length
            );

            return (
              <article
                key={veh.id}
                className={`bay-card ${veh.isDefault ? 'bay-card--default' : ''}`}
              >
                <div className="bay-card__head">
                  <div className="bay-card__badges">
                    <span className="chip tabular-nums">
                      Bay {String(idx + 1).padStart(2, '0')}
                    </span>
                    {veh.isDefault && (
                      <span className="badge-driver">Default</span>
                    )}
                    <StatusBadge status={veh.verificationStatus} />
                  </div>
                  <span className="plate-badge" translate="no">
                    {veh.registration}
                  </span>
                </div>

                <div className="bay-card__stall">
                  <VehicleSvg
                    vehicle={veh.type}
                    color={veh.color}
                    width={96}
                    height={52}
                  />
                  <div className="bay-card__identity">
                    <h3>{veh.model}</h3>
                    <p>
                      {veh.color} · {veh.type} · {veh.fuelType} ·{' '}
                      <span className="tabular-nums">
                        {veh.seats} {veh.seats === 1 ? 'seat' : 'seats'}
                      </span>
                    </p>
                    {featuresPreview.length > 0 && (
                      <div className="ride-card__chips">
                        {featuresPreview.map((f) => (
                          <span key={f} className="chip">
                            {f}
                          </span>
                        ))}
                        {extraFeatures > 0 && (
                          <span className="chip">+{extraFeatures}</span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {veh.verificationStatus !== 'Verified' && !veh.archivedAt && (
                  <p className="bay-card__notice">
                    Verify Licence, RC, Insurance &amp; PUC before publishing rides.
                  </p>
                )}

                <div className="bay-card__actions">
                  {!veh.archivedAt && !veh.isDefault && (
                    <PillButton
                      variant="ghost"
                      size="sm"
                      onClick={() => handleSetDefault(veh)}
                    >
                      Set Default
                    </PillButton>
                  )}
                  <PillButton
                    variant="ghost"
                    size="sm"
                    onClick={() => handleEdit(veh)}
                  >
                    Edit
                  </PillButton>
                  <PillButton
                    variant={docsOpen ? 'secondary' : 'ghost'}
                    size="sm"
                    aria-expanded={docsOpen}
                    onClick={() => {
                      playToggleClick();
                      setOpenDocsId(docsOpen ? '' : veh.id);
                    }}
                  >
                    Docs ({verifiedDocs}/4)
                  </PillButton>
                  <PillButton
                    variant="ghost"
                    size="sm"
                    onClick={() => handleArchiveToggle(veh, !veh.archivedAt)}
                  >
                    {veh.archivedAt ? 'Restore' : 'Archive'}
                  </PillButton>
                  {veh.archivedAt && (
                    <HoldToDeleteButton
                      label="Delete"
                      ariaLabel={`Hold to permanently delete ${veh.model}`}
                      onHoldTick={(step) => playHoldTick(step)}
                      onDelete={() => handleDelete(veh)}
                    />
                  )}
                </div>

                {docsOpen && (
                  <div className="docs-drawer" aria-label={`Documents for ${veh.model}`}>
                    {DOC_TYPES.map(({ key, label }) => {
                      const doc = veh.documents?.[key] || null;
                      const status = getDocumentEffectiveStatus(doc, today);
                      const errKey = `${veh.id}-${key}`;
                      return (
                        <div key={key} className="doc-row">
                          <div className="doc-row__top">
                            <strong>{label}</strong>
                            <StatusBadge status={status} />
                          </div>

                          <div className="doc-row__controls">
                            <label className="doc-upload-btn">
                              <span>{doc?.fileName ? `Replace (${doc.fileName})` : 'Upload file'}</span>
                              <input
                                type="file"
                                accept=".pdf,.png,.jpg,.jpeg"
                                className="sr-only"
                                onChange={(e) => {
                                  handleDocUpload(veh, key, e.target.files?.[0]);
                                  e.target.value = '';
                                }}
                              />
                            </label>

                            {doc?.fileName && (
                              <>
                                <input
                                  type="date"
                                  aria-label={`${label} expiry date`}
                                  className="field-input doc-date-input"
                                  value={doc.expiresAt || ''}
                                  onChange={(e) =>
                                    handleDocMetaChange(veh, key, {
                                      expiresAt: e.target.value,
                                    })
                                  }
                                />
                                <select
                                  aria-label={`${label} status preview`}
                                  className="field-select doc-status-select"
                                  value={doc.status || 'Pending'}
                                  onChange={(e) =>
                                    handleDocMetaChange(veh, key, {
                                      status: e.target.value,
                                    })
                                  }
                                >
                                  <option value="Pending">Pending</option>
                                  <option value="Verified">Verified</option>
                                  <option value="Rejected">Rejected</option>
                                  <option value="Expired">Expired</option>
                                </select>
                              </>
                            )}
                          </div>

                          {docErrors[errKey] && (
                            <div className="form-error" role="alert">
                              {docErrors[errKey]}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
