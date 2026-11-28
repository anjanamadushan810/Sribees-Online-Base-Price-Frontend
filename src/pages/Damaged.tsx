import { CheckOutlined, QrcodeOutlined, ReloadOutlined, RollbackOutlined, StopOutlined } from '@ant-design/icons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Alert, App, Button, Card, DatePicker, Form, Image, Input, InputNumber, Modal, Segmented, Space, Typography } from 'antd'
import type { Dayjs } from 'dayjs'
import { useEffect, useState } from 'react'
import { api, errorMessage } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import PageHeader from '../components/PageHeader'
import { ErrorState, PageSkeleton, StatCard, StatusPill } from '../components/ui'
import { ResponsiveTable } from '../components/ui/ResponsiveTable'
import { useT } from '../i18n'
import { labelNumbers } from './receiveLogic'
import { fmt } from './textFormat'

type State = 'waiting' | 'replace_due' | 'replaced' | 'loss_pending' | 'loss' | 'loss_rejected'

export interface DamagedLine {
  receipt_line_id: string; state: State; name: string; name_si: string | null
  units: number; on_hand: number; value: string; mrp: string | null
  batch_no: string; receipt_no: string; order_no: string; received_date: string
  supplier_name: string; branch_name: string; note: string | null
  adjustment_no: string | null; online: 'off' | 'pending' | 'sent' | 'refused'
  online_reason: string | null; photos: string[]; days: number
}

interface DamagedOut {
  summary: { waiting: number; replace_due: number; units: number }
  lines: DamagedLine[]; can_decide: boolean
}

const TONE = {
  waiting: 'danger', replace_due: 'warning', replaced: 'success',
  loss_pending: 'warning', loss: 'neutral', loss_rejected: 'danger',
} as const
const CAN_DECIDE: State[] = ['waiting', 'replace_due', 'loss_rejected']

/** A damaged-goods photo: it needs the signed-in user's token, so it is fetched, not linked. */
function DamagePhoto({ id, size = 48 }: { id: string; size?: number }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let gone = false
    let made: string | null = null
    void api.get(`/stock/damaged/photos/${id}`, { responseType: 'blob' }).then((r) => {
      made = URL.createObjectURL(r.data as Blob)
      if (gone) URL.revokeObjectURL(made)
      else setUrl(made)
    }).catch(() => undefined)
    return () => { gone = true; if (made) URL.revokeObjectURL(made) }
  }, [id])
  if (!url) return <div style={{ width: size, height: size, background: 'var(--ant-color-fill-tertiary)', borderRadius: 4 }} />
  return <Image src={url} width={size} height={size} style={{ objectFit: 'cover', borderRadius: 4 }} />
}

/** Owner 2026-11-29: goods that arrived damaged were set aside without QR labels. The owner
 *  or a manager decides: the supplier sends new goods (replacement), or it is a loss. */
export default function Damaged() {
  const { t, lang } = useT()
  const { can } = useAuth()
  const { message } = App.useApp()
  const qc = useQueryClient()
  const [deciding, setDeciding] = useState<{ line: DamagedLine; decision: 'replace' | 'loss' } | null>(null)
  const [replacing, setReplacing] = useState<DamagedLine | null>(null)
  const q = useQuery({
    queryKey: ['damaged'],
    queryFn: async () => (await api.get<DamagedOut>('/stock/damaged')).data,
  })
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['damaged'] })
    void qc.invalidateQueries({ queryKey: ['damaged-summary'] })
  }
  const retry = useMutation({
    mutationFn: async (id: string) => api.post(`/stock/damaged/${id}/retry`),
    onSuccess: refresh,
    onError: (e) => message.error(errorMessage(e)),
  })
  if (q.isError) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />
  if (!q.data) return <PageSkeleton rows={6} />
  const d = q.data
  const name = (r: DamagedLine) => lang === 'si' && r.name_si ? r.name_si : r.name
  const photos = (r: DamagedLine) => (
    <Image.PreviewGroup>
      <Space size={4}>{r.photos.map((p) => <DamagePhoto key={p} id={p} />)}</Space>
    </Image.PreviewGroup>)
  const state = (r: DamagedLine) => (
    <Space direction="vertical" size={2}>
      <StatusPill tone={TONE[r.state]}>{t(`dg.state.${r.state}`)}</StatusPill>
      {r.adjustment_no && <Typography.Text type="secondary">{r.adjustment_no}</Typography.Text>}
      {r.state === 'replaced' && r.online !== 'off' && (
        <Typography.Text type={r.online === 'refused' ? 'danger' : 'secondary'}>
          Online: {t(`hs.online.${r.online}`)}{r.online_reason ? ` (${r.online_reason})` : ''}</Typography.Text>)}
    </Space>)
  const actions = (r: DamagedLine) => (
    <Space wrap size={4}>
      {d.can_decide && CAN_DECIDE.includes(r.state) && r.state !== 'replace_due' && (
        <Button size="small" icon={<RollbackOutlined />} onClick={() => setDeciding({ line: r, decision: 'replace' })}>
          {t('dg.replace')}</Button>)}
      {d.can_decide && CAN_DECIDE.includes(r.state) && (
        <Button size="small" danger icon={<StopOutlined />} onClick={() => setDeciding({ line: r, decision: 'loss' })}>
          {t('dg.loss')}</Button>)}
      {r.state === 'replace_due' && can('grn.create') && (
        <Button size="small" type="primary" icon={<QrcodeOutlined />} onClick={() => setReplacing(r)}>
          {t('dg.newCame')}</Button>)}
      {r.state === 'replaced' && r.online === 'refused' && can('grn.create') && (
        <Button size="small" icon={<ReloadOutlined />} loading={retry.isPending} onClick={() => retry.mutate(r.receipt_line_id)}>
          {t('rcv.online.again')}</Button>)}
    </Space>)
  return (
    <>
      <PageHeader title={t('dg.title')} subtitle={t('dg.hint')} />
      <Space wrap size="middle" style={{ marginBottom: 16 }}>
        <StatCard label={t('dg.waiting')} value={d.summary.waiting} />
        <StatCard label={t('dg.replaceDue')} value={d.summary.replace_due} />
        <StatCard label={t('dg.units')} value={d.summary.units} />
      </Space>
      <Card styles={{ body: { padding: 16 } }}>
        <ResponsiveTable rowKey="receipt_line_id" dataSource={d.lines} size="small"
          pagination={{ pageSize: 20, hideOnSinglePage: true }}
          locale={{ emptyText: <Typography.Text type="secondary">{t('dg.none')}</Typography.Text> }}
          cardFields={[
            { label: '', render: (r) => photos(r) },
            { label: t('home.product'), render: (r) => name(r) },
            { label: t('dg.qty'), render: (r) => <b>{r.units}</b> },
            { label: t('dg.from'), render: (r) => `${r.supplier_name} · ${r.order_no}` },
            { label: t('dg.status'), render: (r) => state(r) },
            { label: '', render: (r) => actions(r) },
          ]}
          columns={[
            { title: t('dg.photos'), render: (_, r) => photos(r) },
            { title: t('home.product'), render: (_, r) => (
              <div>{name(r)}<div className="muted-line">{r.batch_no} · {r.branch_name}</div>
                {r.note && <div className="muted-line">“{r.note}”</div>}</div>) },
            { title: t('dg.from'), render: (_, r) => (
              <div>{r.supplier_name}<div className="muted-line">{r.order_no} · {r.receipt_no} · {r.received_date}</div></div>) },
            { title: t('dg.qty'), align: 'right', render: (_, r) => <b>{r.units}</b> },
            { title: t('dg.value'), align: 'right', render: (_, r) => r.value },
            { title: t('dg.status'), render: (_, r) => state(r) },
            { title: '', render: (_, r) => actions(r) },
          ]} />
      </Card>
      {deciding && <Decide line={deciding.line} decision={deciding.decision} onClose={() => setDeciding(null)}
        onDone={(st) => { message.success(t(`dg.state.${st}`)); setDeciding(null); refresh() }} />}
      {replacing && <NewGoods line={replacing} onClose={() => setReplacing(null)}
        onDone={(n) => { message.success(fmt(t('dg.replacedOk'), { n })); setReplacing(null); refresh() }} />}
    </>
  )
}

function Decide({ line, decision, onClose, onDone }: {
  line: DamagedLine; decision: 'replace' | 'loss'; onClose: () => void; onDone: (state: State) => void
}) {
  const { t } = useT()
  const [note, setNote] = useState('')
  const save = useMutation({
    mutationFn: async () => (await api.post<{ state: State }>(
      `/stock/damaged/${line.receipt_line_id}/decide`, { decision, note: note.trim() || null })).data,
    onSuccess: (r) => onDone(r.state),
  })
  return (
    <Modal open title={`${t(decision === 'replace' ? 'dg.replace' : 'dg.loss')}: ${line.name}`}
      onCancel={onClose} cancelText={t('rcv.back')} okText={t('dg.confirm')}
      okButtonProps={{ danger: decision === 'loss', icon: <CheckOutlined />, loading: save.isPending }}
      onOk={() => save.mutate()}>
      <Typography.Paragraph>
        {fmt(t(decision === 'replace' ? 'dg.replaceHint' : 'dg.lossHint'), { n: line.units, value: line.value })}
      </Typography.Paragraph>
      <Form layout="vertical" component="div">
        <Form.Item label={t('dg.note')}>
          <Input.TextArea maxLength={500} autoSize={{ minRows: 2, maxRows: 5 }} value={note}
            onChange={(e) => setNote(e.target.value)} />
        </Form.Item>
      </Form>
      {save.isError && <Alert type="error" showIcon message={errorMessage(save.error)} />}
    </Modal>
  )
}

/** The supplier's new goods came: the expiry, and one QR label per new unit. */
function NewGoods({ line, onClose, onDone }: {
  line: DamagedLine; onClose: () => void; onDone: (n: number) => void
}) {
  const { t } = useT()
  const [mode, setMode] = useState<'scan' | 'strip'>('scan')
  const [text, setText] = useState('')
  const [start, setStart] = useState('')
  const [count, setCount] = useState<number | null>(line.on_hand)
  const [expiry, setExpiry] = useState<Dayjs | null>(null)
  const numbers = labelNumbers(text)
  const n = mode === 'scan' ? numbers.length : (count ?? 0)
  const save = useMutation({
    mutationFn: async () => (await api.post<{ units: number }>(
      `/stock/damaged/${line.receipt_line_id}/replace`, {
        expiry_date: expiry?.format('YYYY-MM-DD'),
        ...(mode === 'scan' ? { numbers } : { start: start.trim(), count }),
      })).data,
    onSuccess: (r) => onDone(r.units),
  })
  return (
    <Modal open title={`${t('dg.newCame')}: ${line.name}`} onCancel={onClose} cancelText={t('rcv.back')}
      okText={t('hs.takeOk')} onOk={() => save.mutate()}
      okButtonProps={{ disabled: n !== line.on_hand || !expiry, loading: save.isPending }}>
      <Typography.Paragraph type="secondary">{fmt(t('dg.newHint'), { n: line.on_hand })}</Typography.Paragraph>
      <Form layout="vertical" component="div">
        <Form.Item label={t('ex.expiry')} required>
          <DatePicker value={expiry} onChange={setExpiry} format="YYYY-MM-DD" />
        </Form.Item>
      </Form>
      <Segmented style={{ marginBottom: 12 }} value={mode} onChange={(v) => setMode(v as 'scan' | 'strip')}
        options={[{ value: 'scan', label: t('hs.byScan') }, { value: 'strip', label: t('hs.byStrip') }]} />
      <Form layout="vertical" component="div">
        {mode === 'scan'
          ? <Form.Item label={fmt(t('hs.scanned'), { n: numbers.length, left: line.on_hand })}>
              <Input.TextArea autoFocus autoSize={{ minRows: 3, maxRows: 8 }} value={text}
                placeholder={t('qb.labelsHint')} onChange={(e) => setText(e.target.value)} />
            </Form.Item>
          : <Space wrap>
              <Form.Item label={t('hs.first')}>
                <Input style={{ width: 180 }} value={start} onChange={(e) => setStart(e.target.value)} />
              </Form.Item>
              <Form.Item label={t('hs.howMany')}>
                <InputNumber min={1} max={line.on_hand} precision={0} value={count} onChange={(v) => setCount(v)} />
              </Form.Item>
            </Space>}
      </Form>
      {save.isError && <Alert type="error" showIcon message={errorMessage(save.error)} />}
    </Modal>
  )
}
