import { useState, useEffect } from 'react'

// ── Types ─────────────────────────────────────────────────────
type Baby = 'a' | 'b'
interface MedRecord {
  id: string
  baby: Baby
  medName: string
  amount: string        // e.g. "1mL"
  givenAt: string       // ISO timestamp
  note?: string
  tempC?: number        // 체온 (선택)
}
interface Settings {
  birthDate: string
  babyNames: Record<Baby, string>
}

// ── Preset meds ───────────────────────────────────────────────
const MED_PRESETS = [
  { name: '챔프시럽 (이부프로펜)', interval: 8, unit: 'mL', warning: '8시간 간격', color: '#c8360a' },
  { name: '타이레놀시럽 (아세트아미노펜)', interval: 6, unit: 'mL', warning: '4~6시간 간격', color: '#b57700' },
  { name: '알비스시럽', interval: 8, unit: 'mL', warning: '8시간 간격', color: '#156936' },
  { name: '항생제', interval: 8, unit: 'mL', warning: '처방 간격 준수', color: '#165496' },
  { name: '비타민D', interval: 24, unit: '방울', warning: '1일 1회', color: '#7c4d00' },
  { name: '직접 입력', interval: 0, unit: '', warning: '', color: '#555' },
]

const STORAGE_KEY = 'med-log-v1'
const SETTINGS_KEY = 'med-log-settings-v1'

function fmt(iso: string) {
  const d = new Date(iso)
  return d.toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}
function elapsed(iso: string) {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
  if (m < 60) return `${m}분 전`
  const h = Math.floor(m / 60)
  const rm = m % 60
  return rm > 0 ? `${h}시간 ${rm}분 전` : `${h}시간 전`
}
function minutesSince(iso: string) {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 60000)
}
function uid() { return Math.random().toString(36).slice(2) }

// ── Main App ──────────────────────────────────────────────────
export default function App() {
  const [records, setRecords] = useState<MedRecord[]>(() => {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]') } catch { return [] }
  })
  const [settings, setSettings] = useState<Settings>(() => {
    try {
      return JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null') ?? {
        birthDate: '2026-04-09', babyNames: { a: '아둥이', b: '바둥이' },
      }
    } catch { return { birthDate: '2026-04-09', babyNames: { a: '아둥이', b: '바둥이' } } }
  })

  const [activeBaby, setActiveBaby] = useState<Baby>('a')
  const [showForm, setShowForm] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [, setTick] = useState(0)

  // 1분마다 화면 갱신 (경과 시간 업데이트)
  useEffect(() => {
    const t = setInterval(() => setTick(x => x + 1), 60000)
    return () => clearInterval(t)
  }, [])

  function save(recs: MedRecord[]) {
    setRecords(recs)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(recs))
  }
  function saveSettings(s: Settings) {
    setSettings(s)
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s))
  }
  function del(id: string) {
    if (confirm('이 기록을 삭제할까요?')) save(records.filter(r => r.id !== id))
  }

  const babyRecs = records.filter(r => r.baby === activeBaby)
    .sort((a, b) => new Date(b.givenAt).getTime() - new Date(a.givenAt).getTime())

  // Check for dangerous repeat doses
  function getDanger(rec: MedRecord) {
    const preset = MED_PRESETS.find(p => p.name === rec.medName)
    if (!preset || preset.interval === 0) return null
    const intervalMin = preset.interval * 60
    const mins = minutesSince(rec.givenAt)
    if (mins < intervalMin) {
      const remaining = intervalMin - mins
      const rh = Math.floor(remaining / 60)
      const rm = remaining % 60
      return { text: rh > 0 ? `${rh}시간 ${rm}분 후 투약 가능` : `${rm}분 후 투약 가능`, ok: false }
    }
    return { text: '투약 가능', ok: true }
  }

  // Latest record per med per baby (for status overview)
  const medStatus: Record<string, MedRecord & { danger: ReturnType<typeof getDanger> }> = {}
  babyRecs.forEach(r => {
    if (!medStatus[r.medName]) {
      medStatus[r.medName] = { ...r, danger: getDanger(r) }
    }
  })

  return (
    <div className="min-h-screen" style={{ background: '#f0f4f8' }}>
      {/* Header */}
      <header className="sticky top-0 z-40 shadow" style={{ background: '#0f4c75' }}>
        <div className="max-w-lg mx-auto px-4 py-3 flex items-center justify-between">
          <div>
            <h1 className="text-lg font-bold text-white">💊 메디로그</h1>
            <p className="text-xs text-blue-200 opacity-70">쌍둥이 투약 기록 & 중복 방지</p>
          </div>
          <div className="flex items-center gap-2">
            {/* Baby tabs */}
            <div className="flex rounded-xl overflow-hidden border border-blue-400/30">
              {(['a', 'b'] as Baby[]).map(b => (
                <button key={b} onClick={() => setActiveBaby(b)}
                  className="px-3 py-1.5 text-sm font-semibold transition"
                  style={{
                    background: activeBaby === b ? '#1e7abf' : 'transparent',
                    color: activeBaby === b ? 'white' : '#93c5fd',
                  }}>
                  {settings.babyNames[b]}
                </button>
              ))}
            </div>
            <button onClick={() => setShowSettings(true)}
              className="w-8 h-8 flex items-center justify-center rounded-lg text-blue-200 hover:bg-blue-800/50">
              ⚙️
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-lg mx-auto px-4 py-4 space-y-4">
        {/* Status cards */}
        {Object.keys(medStatus).length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">최근 투약 현황</p>
            {Object.values(medStatus).map(r => (
              <div key={r.medName} className={`rounded-xl p-4 flex items-center justify-between shadow-sm ${!r.danger?.ok ? 'pulse-danger' : ''}`}
                style={{ background: r.danger?.ok === false ? '#fee2e2' : '#e8f5e9' }}>
                <div>
                  <p className="font-semibold text-sm" style={{ color: r.danger?.ok === false ? '#991b1b' : '#1b5e20' }}>
                    {r.medName}
                  </p>
                  <p className="text-xs mt-0.5" style={{ color: r.danger?.ok === false ? '#b91c1c' : '#2e7d32' }}>
                    {elapsed(r.givenAt)} 투약 · {r.amount}
                  </p>
                </div>
                <div className="text-right">
                  <span className="inline-block px-2 py-1 rounded-lg text-xs font-bold"
                    style={{
                      background: r.danger?.ok === false ? '#ef4444' : '#4caf50',
                      color: 'white',
                    }}>
                    {r.danger?.ok === false ? '⚠️ 대기 중' : '✅ 투약 가능'}
                  </span>
                  {r.danger && (
                    <p className="text-[10px] mt-1" style={{ color: r.danger.ok === false ? '#b91c1c' : '#388e3c' }}>
                      {r.danger.text}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Add button */}
        <button onClick={() => setShowForm(true)}
          className="w-full py-4 rounded-2xl font-bold text-white text-lg shadow-lg flex items-center justify-center gap-2 hover:opacity-90 active:scale-95 transition"
          style={{ background: '#0f4c75' }}>
          + 투약 기록 추가
        </button>

        {/* Records list */}
        {babyRecs.length === 0 ? (
          <div className="text-center py-12 text-gray-400">
            <div className="text-5xl mb-3">💊</div>
            <p className="text-sm">{settings.babyNames[activeBaby]}의 투약 기록이 없어요</p>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">기록 내역</p>
            {babyRecs.slice(0, 30).map(r => {
              const danger = getDanger(r)
              return (
                <div key={r.id} className="bg-white rounded-xl px-4 py-3 shadow-sm flex items-start justify-between fade-slide">
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-gray-800">{r.medName}</span>
                      {r.amount && <span className="text-xs px-1.5 py-0.5 rounded bg-gray-100 text-gray-600">{r.amount}</span>}
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5">{fmt(r.givenAt)} ({elapsed(r.givenAt)})</p>
                    {r.tempC && <p className="text-xs text-orange-600 mt-0.5">🌡️ {r.tempC}°C</p>}
                    {r.note && <p className="text-xs text-gray-600 mt-1 italic">{r.note}</p>}
                    {danger && !danger.ok && (
                      <p className="text-xs font-semibold text-red-500 mt-1">⚠️ {danger.text}</p>
                    )}
                  </div>
                  <button onClick={() => del(r.id)}
                    className="text-gray-300 hover:text-red-400 transition ml-2 flex-shrink-0 text-xl">×</button>
                </div>
              )
            })}
          </div>
        )}

        {/* Danger notice */}
        <div className="rounded-xl p-4 text-xs text-gray-500 border" style={{ borderColor: '#e0e0e0', background: '#fafafa' }}>
          ⚠️ 이부프로펜(챔프)은 <strong>8시간</strong>, 아세트아미노펜(타이레놀)은 <strong>4~6시간</strong> 간격을 반드시 지켜주세요.
          의심스러우면 소아과 또는 1339(의료상담)로 문의하세요.
        </div>
      </main>

      {/* Add form modal */}
      {showForm && (
        <AddForm
          babyName={settings.babyNames[activeBaby]}
          onSave={rec => { save([{ ...rec, id: uid(), baby: activeBaby }, ...records]); setShowForm(false) }}
          onClose={() => setShowForm(false)}
        />
      )}

      {/* Settings modal */}
      {showSettings && (
        <SettingsModal
          settings={settings}
          onSave={s => { saveSettings(s); setShowSettings(false) }}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  )
}

// ── Add Form ──────────────────────────────────────────────────
function AddForm({ babyName, onSave, onClose }: {
  babyName: string
  onSave: (rec: Omit<MedRecord, 'id' | 'baby'>) => void
  onClose: () => void
}) {
  const [preset, setPreset] = useState(MED_PRESETS[0])
  const [medName, setMedName] = useState(MED_PRESETS[0].name)
  const [amount, setAmount] = useState('')
  const [unit, setUnit] = useState(MED_PRESETS[0].unit)
  const [givenAt, setGivenAt] = useState(toLocalInput(new Date()))
  const [tempC, setTempC] = useState('')
  const [note, setNote] = useState('')
  const [customName, setCustomName] = useState('')

  function toLocalInput(d: Date) {
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
  }

  function handlePreset(p: typeof MED_PRESETS[0]) {
    setPreset(p)
    if (p.name !== '직접 입력') setMedName(p.name)
    setUnit(p.unit)
  }

  function handleSave() {
    const name = preset.name === '직접 입력' ? customName : medName
    if (!name) return alert('약 이름을 입력해주세요')
    onSave({
      medName: name,
      amount: amount ? `${amount}${unit}` : '',
      givenAt: new Date(givenAt).toISOString(),
      tempC: tempC ? parseFloat(tempC) : undefined,
      note: note || undefined,
    })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.7)' }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="w-full max-w-lg rounded-2xl overflow-hidden shadow-2xl bg-white" style={{ maxHeight: '90vh', overflowY: 'auto' }}>
        <div className="px-5 py-4" style={{ background: '#0f4c75' }}>
          <h3 className="text-lg font-bold text-white">💊 투약 기록 — {babyName}</h3>
        </div>
        <div className="p-5 space-y-4">
          {/* Preset grid */}
          <div>
            <p className="text-xs font-semibold text-gray-500 mb-2">약 선택</p>
            <div className="grid grid-cols-2 gap-2">
              {MED_PRESETS.map(p => (
                <button key={p.name} onClick={() => handlePreset(p)}
                  className="px-3 py-2 rounded-xl text-left text-xs font-medium transition border-2"
                  style={{
                    borderColor: preset.name === p.name ? p.color : '#e0e0e0',
                    background: preset.name === p.name ? `${p.color}18` : 'white',
                    color: preset.name === p.name ? p.color : '#555',
                  }}>
                  {p.name}
                  {p.warning && <span className="block text-[10px] opacity-70 mt-0.5">{p.warning}</span>}
                </button>
              ))}
            </div>
          </div>

          {/* Custom name */}
          {preset.name === '직접 입력' && (
            <div>
              <label className="block text-xs font-semibold text-gray-500 mb-1">약 이름</label>
              <input value={customName} onChange={e => setCustomName(e.target.value)}
                placeholder="약 이름 입력" className="w-full border rounded-xl px-3 py-2 text-sm" />
            </div>
          )}

          {/* Amount */}
          <div className="flex gap-2">
            <div className="flex-1">
              <label className="block text-xs font-semibold text-gray-500 mb-1">용량</label>
              <input type="number" value={amount} onChange={e => setAmount(e.target.value)}
                placeholder="예: 2.5" className="w-full border rounded-xl px-3 py-2 text-sm" step="0.5" />
            </div>
            <div style={{ width: 80 }}>
              <label className="block text-xs font-semibold text-gray-500 mb-1">단위</label>
              <input value={unit} onChange={e => setUnit(e.target.value)}
                placeholder="mL" className="w-full border rounded-xl px-3 py-2 text-sm" />
            </div>
          </div>

          {/* Time */}
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1">투약 시간</label>
            <input type="datetime-local" value={givenAt} onChange={e => setGivenAt(e.target.value)}
              className="w-full border rounded-xl px-3 py-2 text-sm" />
          </div>

          {/* Temperature */}
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1">체온 (선택)</label>
            <div className="flex items-center gap-2">
              <input type="number" value={tempC} onChange={e => setTempC(e.target.value)}
                placeholder="예: 38.5" step="0.1" className="flex-1 border rounded-xl px-3 py-2 text-sm" />
              <span className="text-sm text-gray-500">°C</span>
            </div>
          </div>

          {/* Note */}
          <div>
            <label className="block text-xs font-semibold text-gray-500 mb-1">메모 (선택)</label>
            <input value={note} onChange={e => setNote(e.target.value)}
              placeholder="예: 팔 부위에 발진 있었음" className="w-full border rounded-xl px-3 py-2 text-sm" />
          </div>

          <div className="flex gap-2">
            <button onClick={onClose} className="flex-1 py-3 rounded-xl border font-medium text-gray-600">취소</button>
            <button onClick={handleSave}
              className="flex-1 py-3 rounded-xl font-bold text-white"
              style={{ background: '#0f4c75' }}>기록</button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ── Settings ──────────────────────────────────────────────────
function SettingsModal({ settings, onSave, onClose }: {
  settings: Settings
  onSave: (s: Settings) => void
  onClose: () => void
}) {
  const [s, setS] = useState(settings)
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.7)' }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-5 space-y-4">
        <h3 className="font-bold text-gray-800">⚙️ 설정</h3>
        {(['a', 'b'] as Baby[]).map(b => (
          <div key={b}>
            <label className="block text-xs font-semibold text-gray-500 mb-1">{b === 'a' ? '첫째' : '둘째'} 이름</label>
            <input value={s.babyNames[b]} onChange={e => setS({ ...s, babyNames: { ...s.babyNames, [b]: e.target.value } })}
              className="w-full border rounded-xl px-3 py-2 text-sm" />
          </div>
        ))}
        <div className="flex gap-2">
          <button onClick={onClose} className="flex-1 py-2.5 rounded-xl border text-gray-600 font-medium">취소</button>
          <button onClick={() => onSave(s)}
            className="flex-1 py-2.5 rounded-xl font-bold text-white"
            style={{ background: '#0f4c75' }}>저장</button>
        </div>
      </div>
    </div>
  )
}
