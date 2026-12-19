import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '../lib/api'

// ── Metadata ──────────────────────────────────────────────────────────────────

const SETTING_META: Record<string, {
  label: string
  desc: string
  type: 'text' | 'number' | 'enum' | 'toggle'
  options?: string[]
  unit?: string
  min?: number
}> = {
  commission_strategy: {
    label: 'Mode de commission',
    desc: 'ONE_STAKE : le collecteur garde l\'équivalent d\'une mise par carnet. PERCENTAGE : il prend un % du total collecté.',
    type: 'enum',
    options: ['ONE_STAKE', 'PERCENTAGE'],
  },
  commission_value: {
    label: 'Valeur de la commission',
    desc: 'Montant fixe (ONE_STAKE) ou pourcentage (PERCENTAGE).',
    type: 'number',
    min: 0,
  },
  stake_min: {
    label: 'Mise minimale',
    desc: 'Un client ne peut pas avoir une mise inférieure à ce montant.',
    type: 'number',
    unit: 'F CFA',
    min: 0,
  },
  stake_max: {
    label: 'Mise maximale',
    desc: 'Un client ne peut pas avoir une mise supérieure à ce montant.',
    type: 'number',
    unit: 'F CFA',
    min: 0,
  },
  stake_step: {
    label: 'Multiple de mise',
    desc: 'La mise doit être un multiple de ce nombre. Ex: 25 → mises autorisées: 100, 125, 150…',
    type: 'number',
    unit: 'F CFA',
    min: 1,
  },
  cycle_default_length: {
    label: 'Durée d\'un cycle',
    desc: 'Nombre de jours dans un cycle tontine (en général 31 jours).',
    type: 'number',
    unit: 'jours',
    min: 1,
  },
  gps_alert_distance_m: {
    label: 'Distance GPS d\'alerte',
    desc: 'Alerte si le collecteur enregistre une collecte à plus de X mètres du domicile du client.',
    type: 'number',
    unit: 'm',
    min: 0,
  },
  inactive_days: {
    label: 'Inactivité client',
    desc: 'Déclenche une alerte si un client n\'a pas été visité depuis ce nombre de jours.',
    type: 'number',
    unit: 'jours',
    min: 1,
  },
  spot_checks_per_collector_week: {
    label: 'Contrôles par semaine',
    desc: 'Nombre de visites terrain qu\'un superviseur doit effectuer par collecteur chaque semaine.',
    type: 'number',
    unit: '/sem',
    min: 0,
  },
  office_phone: {
    label: 'Téléphone du bureau',
    desc: 'Numéro de contact principal affiché sur les reçus et notifications.',
    type: 'text',
  },
  company_name: {
    label: 'Nom de la société',
    desc: 'Nom affiché sur les reçus, stickers et e-mails.',
    type: 'text',
  },
}

const GROUPS: Array<{ id: string; label: string; icon: JSX.Element; color: string; keys: string[] }> = [
  {
    id: 'commission',
    label: 'Commission du collecteur',
    color: 'text-violet-600 bg-violet-50',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
          d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    ),
    keys: ['commission_strategy', 'commission_value'],
  },
  {
    id: 'mise',
    label: 'Collecte & Mise',
    color: 'text-blue-600 bg-blue-50',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
          d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
      </svg>
    ),
    keys: ['stake_min', 'stake_max', 'stake_step', 'cycle_default_length'],
  },
  {
    id: 'alerts',
    label: 'Alertes & Supervision',
    color: 'text-amber-600 bg-amber-50',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
          d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
      </svg>
    ),
    keys: ['gps_alert_distance_m', 'inactive_days', 'spot_checks_per_collector_week'],
  },
  {
    id: 'company',
    label: 'Société',
    color: 'text-emerald-600 bg-emerald-50',
    icon: (
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
          d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-2 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
      </svg>
    ),
    keys: ['office_phone', 'company_name'],
  },
]

const HIDDEN = new Set(['sms_weekly_enabled', 'sms_unit_cost_xof'])

// ── Helpers ───────────────────────────────────────────────────────────────────

function parseValue(raw: string, original: unknown): unknown {
  if (typeof original === 'boolean') return raw === 'true'
  if (typeof original === 'number') {
    const n = Number(raw)
    return isNaN(n) ? original : n
  }
  return raw
}

function displayValue(value: unknown, _meta: (typeof SETTING_META)[string] | undefined): string {
  if (value === null || value === undefined) return '—'
  if (typeof value === 'string') return value.replace(/^"|"$/g, '')
  return String(value)
}

// ── SettingRow ─────────────────────────────────────────────────────────────────

function SettingRow({ name, value, isLast }: { name: string; value: unknown; isLast: boolean }) {
  const qc = useQueryClient()
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(String(value))
  const [flash, setFlash] = useState<{ ok: boolean; msg: string } | null>(null)

  const meta = SETTING_META[name]
  const label = meta?.label ?? name
  const desc  = meta?.desc  ?? ''
  const type  = meta?.type  ?? 'text'

  const save = useMutation({
    mutationFn: () => api.patch(`/settings/${name}`, { value: parseValue(draft, value) }),
    onSuccess: () => {
      setEditing(false)
      setFlash({ ok: true, msg: 'Enregistré' })
      qc.invalidateQueries({ queryKey: ['settings'] })
      setTimeout(() => setFlash(null), 2500)
    },
    onError: (err: any) => {
      setFlash({ ok: false, msg: err?.response?.data?.error?.message ?? 'Erreur' })
      setTimeout(() => setFlash(null), 4000)
    },
  })

  const displayed = displayValue(value, meta)

  return (
    <div className={`px-5 py-4 ${!isLast ? 'border-b border-gray-100' : ''}`}>
      {/* View mode */}
      {!editing && (
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-gray-800">{label}</p>
            {desc && <p className="text-xs text-gray-400 mt-0.5 leading-relaxed max-w-md">{desc}</p>}
          </div>
          <div className="flex items-center gap-3 flex-shrink-0 mt-0.5">
            {flash ? (
              <span className={`text-xs font-medium ${flash.ok ? 'text-emerald-600' : 'text-red-500'}`}>
                {flash.msg}
              </span>
            ) : (
              <span className={`
                text-sm font-mono font-semibold px-2.5 py-1 rounded-lg border
                ${type === 'enum'
                  ? 'text-violet-700 bg-violet-50 border-violet-100'
                  : typeof value === 'number'
                    ? 'text-blue-700 bg-blue-50 border-blue-100'
                    : 'text-gray-700 bg-gray-50 border-gray-200'
                }
              `}>
                {displayed}{meta?.unit ? <span className="ml-1 text-xs font-normal opacity-60">{meta.unit}</span> : null}
              </span>
            )}
            <button
              onClick={() => { setDraft(String(value)); setEditing(true) }}
              className="p-1.5 rounded-lg text-gray-300 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
              title="Modifier"
            >
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M15.232 5.232l3.536 3.536M9 13l6.586-6.586a2 2 0 012.828 2.828L11.828 15.828A2 2 0 0110.414 16H8v-2.414a2 2 0 01.586-1.414z" />
              </svg>
            </button>
          </div>
        </div>
      )}

      {/* Edit mode */}
      {editing && (
        <div>
          <p className="text-sm font-medium text-gray-800 mb-2">{label}</p>
          {desc && <p className="text-xs text-gray-400 mb-3 leading-relaxed">{desc}</p>}

          {/* Segmented control for enum */}
          {type === 'enum' && meta?.options && (
            <div className="flex rounded-lg border border-gray-200 overflow-hidden w-fit mb-3">
              {meta.options.map((opt) => (
                <button
                  key={opt}
                  onClick={() => setDraft(opt)}
                  className={`px-4 py-2 text-sm font-medium transition-colors ${
                    draft === opt
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          )}

          {/* Number input */}
          {type === 'number' && (
            <div className="flex items-center gap-2 mb-3">
              <input
                autoFocus
                type="number"
                min={meta?.min}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') save.mutate(); if (e.key === 'Escape') setEditing(false) }}
                className="border border-gray-200 rounded-lg px-3 py-2 text-sm w-36 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              />
              {meta?.unit && <span className="text-sm text-gray-400">{meta.unit}</span>}
            </div>
          )}

          {/* Text input */}
          {type === 'text' && (
            <input
              autoFocus
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') save.mutate(); if (e.key === 'Escape') setEditing(false) }}
              className="border border-gray-200 rounded-lg px-3 py-2 text-sm w-64 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-transparent mb-3"
            />
          )}

          <div className="flex items-center gap-2">
            <button
              onClick={() => save.mutate()}
              disabled={save.isPending}
              className="px-4 py-1.5 bg-indigo-600 text-white text-xs font-semibold rounded-lg hover:bg-indigo-700 disabled:opacity-50 transition-colors"
            >
              {save.isPending ? 'Enregistrement…' : 'Enregistrer'}
            </button>
            <button
              onClick={() => setEditing(false)}
              className="px-3 py-1.5 text-xs text-gray-500 hover:text-gray-800 hover:bg-gray-100 rounded-lg transition-colors"
            >
              Annuler
            </button>
            {flash && (
              <span className={`text-xs font-medium ml-2 ${flash.ok ? 'text-emerald-600' : 'text-red-500'}`}>
                {flash.msg}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// ── GroupCard ──────────────────────────────────────────────────────────────────

function GroupCard({
  group,
  settings,
}: {
  group: (typeof GROUPS)[number]
  settings: Record<string, unknown>
}) {
  const keys = group.keys.filter((k) => !HIDDEN.has(k) && k in settings)
  if (keys.length === 0) return null

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
      {/* Card header */}
      <div className="px-5 py-3.5 border-b border-gray-100 flex items-center gap-2.5">
        <span className={`w-7 h-7 rounded-lg flex items-center justify-center ${group.color}`}>
          {group.icon}
        </span>
        <span className="text-sm font-semibold text-gray-700">{group.label}</span>
      </div>

      {/* Rows */}
      {keys.map((key, i) => (
        <SettingRow key={key} name={key} value={settings[key]} isLast={i === keys.length - 1} />
      ))}
    </div>
  )
}

// ── Page ───────────────────────────────────────────────────────────────────────

export function SettingsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.get('/settings').then((r) => r.data),
  })

  return (
    <div className="max-w-2xl">
      {/* Page header */}
      <div className="mb-6">
        <h2 className="text-2xl font-semibold text-gray-900">Paramètres</h2>
        <p className="text-sm text-gray-400 mt-1">Configuration générale de la plateforme</p>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white rounded-2xl border border-gray-100 h-32 animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {GROUPS.map((group) => (
            <GroupCard key={group.id} group={group} settings={data ?? {}} />
          ))}
        </div>
      )}
    </div>
  )
}
