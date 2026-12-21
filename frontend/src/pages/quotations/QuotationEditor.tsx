import { useState, useRef, useEffect, useTransition } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import { useQuotationEditor } from '@/hooks/useQuotationEditor'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { NumberInput } from '@/components/shared/NumberInput'
import { ClientCombobox } from '@/components/forms/ClientCombobox'

import { QuotationPaper } from './QuotationPaper'
import { LangToggle } from '@/components/shared/LangToggle'
import type { Lang } from '@/lib/invoicing/invoiceLabels'
import { DocumentEditorLayout } from '@/components/editors/DocumentEditorLayout'
import { DeleteConfirmDialog } from '@/components/shared/DeleteConfirmDialog'
import { useDocumentScaling } from '@/hooks/useDocumentScaling'
import { useDocumentExport } from '@/hooks/useDocumentExport'
import { useWhatsAppShare } from '@/hooks/useWhatsAppShare'
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges'
import { DEFAULT_QUOTATION_PRICE_PER_METER, BANK_MANDIRI } from '@/lib/constant'
import { buildQuotationFileName } from '@/lib/helpers'
import { useAuth } from '@/contexts/AuthContext'

export default function QuotationEditor() {
  const { id } = useParams()
  const navigate = useNavigate()
  const componentRef = useRef<HTMLDivElement>(null)
  const { quotation, isLoading, save, isSaving, deleteQuotation, isDeleting } =
    useQuotationEditor(id)

  const { containerRef: previewContainerRef, scale: previewScale } =
    useDocumentScaling()
  const { generateJpeg, generatePdf } = useDocumentExport(componentRef)
  const [isDownloading, startDownload] = useTransition()
  const { share: shareViaWhatsApp } = useWhatsAppShare()
  const { hasUnsavedChanges, markAsDirty, markAsClean, handleBack } =
    useUnsavedChanges('/quotations')

  const { can, isSuperAdmin } = useAuth()
  const isRestricted =
    can('manage_quotations_restricted') && !can('manage_quotations')


  const [quotationNumber, setQuotationNumber] = useState('')
  const [status, setStatus] = useState('draft')
  const [paidDate, setPaidDate] = useState('')
  const [address, setAddress] = useState('')
  const [projectArea, setProjectArea] = useState(0)
  const [pricePerMeter, setPricePerMeter] = useState(
    DEFAULT_QUOTATION_PRICE_PER_METER
  )
  const [discountPercent, setDiscountPercent] = useState(0)
  const [bankDetails, setBankDetails] = useState(BANK_MANDIRI)
  const [selectedClientId, setSelectedClientId] = useState('')
  const [selectedClientData, setSelectedClientData] = useState<any>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [lang, setLang] = useState<Lang>('en')

  const qrLink = `${import.meta.env.VITE_FE_LINK_URL}/verify/quotations/${id}`
  const contractValue = projectArea * pricePerMeter
  const grandTotal =
    discountPercent > 0
      ? contractValue * (1 - discountPercent / 100)
      : contractValue

  useEffect(() => {
    if (!quotation) return
    if (!quotation.quotation_number) {
      const autoNum = `Q-${new Date().toISOString().slice(0, 7).replace('-', '')}-${id?.substring(0, 4).toUpperCase()}`
      setQuotationNumber(autoNum)
    } else {
      setQuotationNumber(quotation.quotation_number)
    }
    setStatus(quotation.status || 'draft')
    setPaidDate(quotation.paid_date || '')
    const clientObj = quotation.expand?.client_id
    if (quotation.client_id) {
      setSelectedClientId(quotation.client_id)
      setSelectedClientData(clientObj)
    }
    setAddress(quotation.address || clientObj?.address || '')
    setProjectArea(quotation.project_area || 0)
    setPricePerMeter(
      quotation.price_per_meter || DEFAULT_QUOTATION_PRICE_PER_METER
    )
    setDiscountPercent(quotation.discount_percent || 0)
    if (quotation.bank_details) setBankDetails(quotation.bank_details)
    markAsClean()
  }, [quotation, id])

  const handleClientChange = (newClientId: string) => {
    markAsDirty()
    setSelectedClientId(newClientId)
  }

  const handleShareWA = () => {
    const message = `Dear ${selectedClientData?.company_name},\n\nYour quotation from RH Studio is ready! Please find the document through the link below:\n${qrLink}\n\nDon't hesitate to reach out if you have any questions — we're happy to help.\n\nBest,\nRH Studio`
    shareViaWhatsApp(selectedClientData?.phone, message)
  }

  const handleDownloadOfficial = () => {
    startDownload(async () => {
      try {
        const fileName = buildQuotationFileName(
          selectedClientData?.company_name || 'document',
          selectedClientData?.salutation,
          quotation?.project_area
        )
        await generatePdf(`${fileName}.pdf`)
        toast.success('PDF downloaded successfully')
      } catch {
        toast.error('Failed to generate PDF')
      }
    })
  }

  const handleSave = async () => {
    const effectiveArea = isRestricted
      ? quotation?.project_area || 0
      : projectArea
    const effectiveContract = effectiveArea * pricePerMeter
    const effectiveGrandTotal =
      discountPercent > 0
        ? effectiveContract * (1 - discountPercent / 100)
        : effectiveContract

    const formData = new FormData()
    formData.append('client_id', selectedClientId)
    formData.append('quotation_number', quotationNumber)
    if (!isRestricted) {
      formData.append('status', status)
      formData.append('paid_date', paidDate)
      formData.append('project_area', String(projectArea))
      formData.append('bank_details', bankDetails)
    }
    formData.append('address', address)
    formData.append('price_per_meter', String(pricePerMeter))
    formData.append('discount_percent', String(discountPercent))
    formData.append('total_price', String(effectiveGrandTotal))
    formData.append(
      'items',
      JSON.stringify([
        {
          description: 'Design & Architecture Services',
          quantity: effectiveArea,
          price: pricePerMeter,
        },
      ])
    )
    const blob = await generateJpeg()
    if (blob) {
      const jpegName = buildQuotationFileName(
        selectedClientData?.company_name || 'document',
        selectedClientData?.salutation,
        quotation?.project_area
      )
      formData.append('document_file', blob, `${jpegName}.jpg`)
    }
    save(formData, { onSuccess: () => markAsClean() })
  }

  if (isLoading)
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="animate-spin text-primary h-8 w-8" />
      </div>
    )

  return (
    <>
      <DocumentEditorLayout
        documentNumber={quotationNumber}
        hasUnsavedChanges={hasUnsavedChanges}
        onBack={handleBack}
        totalLabel="Grand Total"
        total={grandTotal}
        isSaving={isSaving}
        isDownloading={isDownloading}
        onSave={handleSave}
        onShareWA={handleShareWA}
        onDownload={handleDownloadOfficial}
        onDelete={isSuperAdmin ? () => setDeleteOpen(true) : undefined}
        isDeleting={isDeleting}
        previewContainerRef={previewContainerRef}
        previewScale={previewScale}
        leftPanel={
          <div className="p-4 sm:p-6 space-y-6">
            <div className="space-y-4 pb-6">
              <h3 className="font-semibold text-xs uppercase tracking-wide text-slate-500 border-b pb-2">
                Quotation Details
              </h3>

              <div className="space-y-1">
                <Label className="text-[10px] text-slate-500">Client</Label>
                <ClientCombobox
                  value={selectedClientId}
                  onChange={handleClientChange}
                  className="h-8 text-xs bg-white"
                  clearable={false}
                  onClientSelect={(client) => {
                    setSelectedClientData(client)
                    setAddress(client.address || '')
                    markAsDirty()
                  }}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-[10px] text-slate-500">Status</Label>
                  <Select
                    value={status}
                    disabled={isRestricted}
                    onValueChange={(val) => {
                      setStatus(val)
                      if (val === 'paid' && !paidDate) {
                        setPaidDate(new Date().toISOString().split('T')[0])
                      } else if (val !== 'paid') {
                        setPaidDate('')
                      }
                      markAsDirty()
                    }}
                  >
                    <SelectTrigger className="h-8 text-xs bg-white">
                      <SelectValue placeholder="Select Status" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="draft">Draft</SelectItem>
                      <SelectItem value="paid">Paid</SelectItem>
                      <SelectItem value="rejected">Rejected</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] text-slate-500">Paid Date</Label>
                  <input
                    type="date"
                    value={paidDate}
                    disabled={status !== 'paid' || isRestricted}
                    onChange={(e) => {
                      setPaidDate(e.target.value)
                      markAsDirty()
                    }}
                    className="h-8 w-full rounded-md border border-input bg-white px-2 text-xs disabled:opacity-50 disabled:cursor-not-allowed"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label className="text-[10px] text-slate-500 block">
                  Project Address
                </Label>
                <Textarea
                  value={address}
                  onChange={(e) => {
                    setAddress(e.target.value)
                    markAsDirty()
                  }}
                  className="text-xs min-h-[60px]"
                  placeholder="Enter project location address..."
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label className="text-[10px] text-slate-500">
                    Area (m²)
                  </Label>
                  <NumberInput
                    value={projectArea}
                    onChange={(val) => {
                      setProjectArea(val)
                      markAsDirty()
                    }}
                    step={1}
                    min={0}
                    placeholder="0"
                    decimal
                    disabled={isRestricted}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] text-slate-500">
                    Price / m²
                  </Label>
                  <NumberInput
                    value={pricePerMeter}
                    onChange={(val) => {
                      setPricePerMeter(val)
                      markAsDirty()
                    }}
                    step={10000}
                    min={0}
                    placeholder="0"
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px] text-slate-500">
                    Discount (%)
                  </Label>
                  <NumberInput
                    value={discountPercent}
                    onChange={(val) => {
                      setDiscountPercent(val)
                      markAsDirty()
                    }}
                    step={0.5}
                    min={0}
                    max={100}
                    placeholder="0"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-4 border-t pt-6">
              <div>
                <Label className="text-xs mb-2 font-semibold text-slate-500 block">
                  Payment Information (PDF Footer)
                </Label>
                <Textarea
                  value={bankDetails}
                  onChange={(e) => {
                    setBankDetails(e.target.value)
                    markAsDirty()
                  }}
                  className="text-xs min-h-[60px] resize-none"
                  disabled={isRestricted}
                />
              </div>
            </div>
          </div>
        }
        previewAbove={<LangToggle lang={lang} onChange={setLang} />}
        preview={
          <QuotationPaper
            qrLink={qrLink}
            ref={componentRef}
            quotationNumber={quotationNumber}
            client={selectedClientData}
            address={address}
            projectArea={projectArea}
            pricePerMeter={pricePerMeter}
            contractValue={contractValue}
            discountPercent={discountPercent}
            grandTotal={grandTotal}
            bankDetails={bankDetails}
            lang={lang}
          />
        }
      />
      <DeleteConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete Quotation?"
        description={`This will permanently delete quotation ${quotationNumber}. This action cannot be undone and all data will be lost.`}
        onConfirm={() => deleteQuotation(undefined, { onSuccess: () => navigate('/quotations') })}
        isLoading={isDeleting}
      />
    </>
  )
}
