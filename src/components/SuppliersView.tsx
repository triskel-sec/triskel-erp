import React, { useState } from 'react';
import {
  Plus,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Landmark,
  PhoneCall,
  Edit3,
  X
} from 'lucide-react';
import type { ErpState, Supplier, UserSession } from '../types/erp';
import { hasPermission, validateMexicanClabe, validateMexicanRfc } from '../lib/business';

interface SuppliersViewProps {
  state: ErpState;
  currentUser: UserSession;
  onCreateSupplier: (payload: {
    name: string;
    rfc: string;
    contactName: string;
    email: string;
    phone: string;
    paymentDays: number;
    bankName: string;
    clabe: string;
  }) => void;
  onUpdateSupplierInfo: (
    supplierId: string,
    payload: { name: string; rfc: string; contactName: string; email: string; phone: string; paymentDays: number }
  ) => void;
  onRequestClabeChange: (
    supplierId: string,
    newClabe: string,
    newBankName: string,
    reason: string,
    phoneVerified: boolean
  ) => void;
  onResolveClabeChange: (supplierId: string, approve: boolean) => void;
}

export const SuppliersView: React.FC<SuppliersViewProps> = ({
  state,
  currentUser,
  onCreateSupplier,
  onUpdateSupplierInfo,
  onRequestClabeChange,
  onResolveClabeChange
}) => {
  const [showNewModal, setShowNewModal] = useState(false);
  const [editTarget, setEditTarget] = useState<Supplier | null>(null);
  const [clabeTarget, setClabeTarget] = useState<Supplier | null>(null);

  // Form states
  const [name, setName] = useState('');
  const [rfc, setRfc] = useState('');
  const [contactName, setContactName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [paymentDays, setPaymentDays] = useState('30');
  const [clabe, setClabe] = useState('');
  const [formErr, setFormErr] = useState<string | null>(null);

  // Cambio de CLABE
  const [newClabe, setNewClabe] = useState('');
  const [changeReason, setChangeReason] = useState('');
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [clabeErr, setClabeErr] = useState<string | null>(null);

  const canEdit = hasPermission(currentUser.role, 'suppliers:edit');
  const canApproveClabe = hasPermission(currentUser.role, 'suppliers:approve_clabe');

  const clabePreview = newClabe.length === 18 ? validateMexicanClabe(newClabe) : null;
  const newSupplierClabePreview = clabe.length === 18 ? validateMexicanClabe(clabe) : null;

  const pendingSuppliers = state.suppliers.filter((s) => s.pendingBankChange !== null);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const rfcRes = validateMexicanRfc(rfc);
    if (!rfcRes.valid) {
      setFormErr(rfcRes.error || 'RFC inválido.');
      return;
    }
    const clabeRes = validateMexicanClabe(clabe);
    if (!clabeRes.valid) {
      setFormErr(clabeRes.error || 'CLABE inválida.');
      return;
    }

    onCreateSupplier({
      name: name.trim(),
      rfc: rfcRes.normalized,
      contactName: contactName.trim(),
      email: email.trim(),
      phone: phone.trim(),
      paymentDays: Math.max(0, Number(paymentDays) || 0),
      bankName: clabeRes.bankName,
      clabe: clabeRes.normalized
    });
    setName('');
    setRfc('');
    setClabe('');
    setFormErr(null);
    setShowNewModal(false);
  };

  const handleEditSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    const rfcRes = validateMexicanRfc(rfc);
    if (!rfcRes.valid) {
      setFormErr(rfcRes.error || 'RFC inválido.');
      return;
    }
    onUpdateSupplierInfo(editTarget.id, {
      name: name.trim(),
      rfc: rfcRes.normalized,
      contactName: contactName.trim(),
      email: email.trim(),
      phone: phone.trim(),
      paymentDays: Math.max(0, Number(paymentDays) || 0)
    });
    setEditTarget(null);
  };

  const handleSubmitClabeChange = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clabeTarget) return;
    const res = validateMexicanClabe(newClabe);
    if (!res.valid) {
      setClabeErr(res.error || 'CLABE inválida.');
      return;
    }
    if (res.normalized === clabeTarget.clabe) {
      setClabeErr('La nueva CLABE es idéntica a la actual.');
      return;
    }
    onRequestClabeChange(clabeTarget.id, res.normalized, res.bankName, changeReason.trim(), phoneVerified);
    setClabeTarget(null);
    setNewClabe('');
    setChangeReason('');
    setPhoneVerified(false);
    setClabeErr(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Proveedores & Protección Anti-Fraude SPEI (SRM)</h2>
          <p className="text-sm text-slate-500">
            Validación matemática de CLABE (algoritmo módulo 10 ABM/Banxico) y doble control Maker-Checker para cambios bancarios.
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() => {
              setName('');
              setRfc('');
              setContactName('');
              setEmail('');
              setPhone('');
              setPaymentDays('30');
              setClabe('');
              setFormErr(null);
              setShowNewModal(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" /> Nuevo Proveedor
          </button>
        )}
      </div>

      {/* Bandeja Maker-Checker de cambios de CLABE pendientes */}
      {pendingSuppliers.length > 0 && (
        <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-5 shadow-sm">
          <div className="mb-3 flex items-center gap-2 text-sm font-extrabold text-amber-900">
            <ShieldAlert className="h-5 w-5 text-rose-600" />
            Solicitudes de Cambio de CLABE Retenidas ({pendingSuppliers.length}) — Control Anti-Fraude BEC
          </div>
          <div className="space-y-3">
            {pendingSuppliers.map((s) => {
              const req = s.pendingBankChange!;
              return (
                <div key={s.id} className="rounded-xl border border-amber-200 bg-white p-4 text-xs shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-bold text-slate-900">{s.name} ({s.rfc})</div>
                      <div className="mt-1 text-slate-600">
                        Solicitado por: <b>{req.requestedBy}</b> ({req.requestedAt}) • Motivo: <i>"{req.reason}"</i>
                      </div>
                      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div className="rounded-lg bg-slate-100 p-2">
                          <span className="font-bold text-slate-500">CLABE Actual Verificada:</span>
                          <div className="font-mono font-bold text-slate-800">{s.bankName} • {s.clabe}</div>
                        </div>
                        <div className="rounded-lg bg-amber-50 p-2 ring-1 ring-amber-200">
                          <span className="font-bold text-amber-800">Nueva CLABE Propuesta:</span>
                          <div className="font-mono font-bold text-slate-900">{req.bankName} • {req.clabe}</div>
                        </div>
                      </div>
                      <div className="mt-2 flex items-center gap-1.5 font-semibold">
                        <PhoneCall className="h-3.5 w-3.5 text-slate-500" />
                        Confirmación telefónica directa con proveedor:{' '}
                        {req.phoneVerified ? (
                          <span className="text-emerald-700">Sí reportada</span>
                        ) : (
                          <span className="text-rose-600">NO CONFIRMADA POR TELÉFONO (Riesgo alto de correo falso)</span>
                        )}
                      </div>
                    </div>

                    {canApproveClabe ? (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => onResolveClabeChange(s.id, true)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 font-bold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-4 w-4" /> Autorizar CLABE
                        </button>
                        <button
                          type="button"
                          onClick={() => onResolveClabeChange(s.id, false)}
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-2 font-bold text-white hover:bg-rose-700"
                        >
                          <XCircle className="h-4 w-4" /> Rechazar
                        </button>
                      </div>
                    ) : (
                      <span className="rounded-lg bg-slate-100 px-3 py-1.5 font-bold text-slate-600">
                        Esperando firma de Admin / Finanzas
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tabla principal de proveedores */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Proveedor / RFC</th>
                <th className="px-4 py-3">Contacto</th>
                <th className="px-4 py-3">Cuenta Bancaria SPEI Activa</th>
                <th className="px-4 py-3">Plazo</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {state.suppliers.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/80">
                  <td className="px-4 py-3">
                    <div className="font-bold text-slate-900">{s.name}</div>
                    <div className="font-mono text-xs text-slate-500">{s.rfc}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    <div className="font-semibold text-slate-800">{s.contactName || '—'}</div>
                    <div>{s.phone} {s.email && `• ${s.email}`}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                      <Landmark className="h-3.5 w-3.5 text-sky-600" />
                      {s.bankName || 'Sin banco'}
                    </div>
                    <div className="font-mono text-xs text-slate-600">{s.clabe}</div>
                    {s.pendingBankChange ? (
                      <span className="mt-1 inline-block rounded bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                        🔒 Cambio pendiente de firma
                      </span>
                    ) : (
                      <span className="mt-1 inline-block rounded bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                        ✓ Dígito Banxico verificado
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold text-slate-600">{s.paymentDays} días</td>
                  <td className="px-4 py-3 text-right">
                    {canEdit && (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setClabeTarget(s);
                            setNewClabe('');
                            setChangeReason('');
                            setPhoneVerified(false);
                            setClabeErr(null);
                          }}
                          className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100"
                        >
                          Solicitar cambio CLABE
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditTarget(s);
                            setName(s.name);
                            setRfc(s.rfc);
                            setContactName(s.contactName);
                            setEmail(s.email);
                            setPhone(s.phone);
                            setPaymentDays(String(s.paymentDays));
                            setFormErr(null);
                          }}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Alta de Proveedor */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form onSubmit={handleCreate} className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Alta de Proveedor</h3>
              <button type="button" onClick={() => setShowNewModal(false)} className="text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>
            {formErr && (
              <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                {formErr}
              </div>
            )}
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Razón Social *</label>
                <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">RFC SAT *</label>
                  <input required value={rfc} onChange={(e) => setRfc(e.target.value.toUpperCase())} className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Días de Crédito</label>
                  <input type="number" min="0" value={paymentDays} onChange={(e) => setPaymentDays(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Contacto</label>
                  <input value={contactName} onChange={(e) => setContactName(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Teléfono</label>
                  <input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600">Email</label>
                  <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">CLABE Interbancaria (18 dígitos) *</label>
                <input
                  required
                  maxLength={18}
                  value={clabe}
                  onChange={(e) => setClabe(e.target.value.replace(/\D/g, ''))}
                  placeholder="012580001984726158"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
                {newSupplierClabePreview && (
                  <p className={`mt-1 text-xs font-bold ${newSupplierClabePreview.valid ? 'text-emerald-700' : 'text-rose-600'}`}>
                    {newSupplierClabePreview.valid
                      ? `✓ Banco detectado: ${newSupplierClabePreview.bankName} (Dígito verificador válido)`
                      : newSupplierClabePreview.error}
                  </p>
                )}
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setShowNewModal(false)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600">
                Cancelar
              </button>
              <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white">
                Guardar Proveedor
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Edición Datos Generales */}
      {editTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form onSubmit={handleEditSave} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="mb-3 text-lg font-bold text-slate-900">Editar Datos de Proveedor</h3>
            {formErr && <div className="mb-3 rounded-lg bg-rose-50 p-2 text-xs font-bold text-rose-700">{formErr}</div>}
            <div className="space-y-3">
              <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Razón social" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input required value={rfc} onChange={(e) => setRfc(e.target.value.toUpperCase())} placeholder="RFC" className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm" />
              <input value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="Contacto" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Teléfono" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
              <input type="number" min="0" value={paymentDays} onChange={(e) => setPaymentDays(e.target.value)} placeholder="Días de pago" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setEditTarget(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600">Cancelar</button>
              <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white">Actualizar</button>
            </div>
          </form>
        </div>
      )}

      {/* Modal Solicitud Anti-Fraude de Cambio de CLABE */}
      {clabeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form onSubmit={handleSubmitClabeChange} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-slate-900">Solicitud de Cambio de CLABE</h3>
            <p className="mt-1 text-xs text-slate-500">
              Por seguridad anti-fraude (BEC), la nueva cuenta <b>no</b> se activará hasta ser revisada y autorizada por Dirección/Finanzas.
            </p>
            {clabeErr && (
              <div className="mt-3 rounded-lg bg-rose-50 p-2.5 text-xs font-bold text-rose-700">{clabeErr}</div>
            )}
            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Nueva CLABE (18 dígitos) *</label>
                <input
                  required
                  maxLength={18}
                  value={newClabe}
                  onChange={(e) => setNewClabe(e.target.value.replace(/\D/g, ''))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
                {clabePreview && (
                  <p className={`mt-1 text-xs font-bold ${clabePreview.valid ? 'text-emerald-700' : 'text-rose-600'}`}>
                    {clabePreview.valid
                      ? `✓ ${clabePreview.bankName} — Dígito módulo 10 válido`
                      : clabePreview.error}
                  </p>
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-600">Justificación / Evidencia *</label>
                <input
                  required
                  value={changeReason}
                  onChange={(e) => setChangeReason(e.target.value)}
                  placeholder="Ej. Carátula bancaria firmada recibida hoy"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <label className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={phoneVerified}
                  onChange={(e) => setPhoneVerified(e.target.checked)}
                  className="mt-0.5 h-4 w-4"
                />
                <span>
                  Confirmo que llamé al teléfono histórico conocido ({clabeTarget.phone || 'registrado'}) y validé verbalmente el cambio de cuenta.
                </span>
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setClabeTarget(null)} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-600">
                Cancelar
              </button>
              <button type="submit" className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700">
                Enviar a Aprobación
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
