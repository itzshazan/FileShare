import { File, FileArchive, FileImage, FileSpreadsheet, FileText, Presentation, type LucideIcon } from 'lucide-react'
import { extOf } from './format'

type Kind = { icon: LucideIcon; tint: string; label: string; group: string }

const PDF: Kind = { icon: FileText, tint: 'text-[#d6452f] bg-[#d6452f]/10', label: 'PDF', group: 'pdf' }
const IMAGE = { icon: FileImage, tint: 'text-[#7c5cd6] bg-[#7c5cd6]/10', group: 'images' }

const KINDS: Record<string, Kind> = {
  '.pdf': PDF,
  '.txt': { icon: FileText, tint: 'text-muted bg-sand', label: 'Text', group: 'text' },
  '.csv': { icon: FileSpreadsheet, tint: 'text-success bg-success-soft', label: 'CSV', group: 'spreadsheets' },
  '.docx': { icon: FileText, tint: 'text-info bg-info-soft', label: 'Word document', group: 'documents' },
  '.xlsx': { icon: FileSpreadsheet, tint: 'text-success bg-success-soft', label: 'Excel workbook', group: 'spreadsheets' },
  '.pptx': { icon: Presentation, tint: 'text-brand bg-brand-soft', label: 'PowerPoint', group: 'documents' },
  '.png': { ...IMAGE, label: 'PNG image' },
  '.jpg': { ...IMAGE, label: 'JPEG image' },
  '.jpeg': { ...IMAGE, label: 'JPEG image' },
  '.zip': { icon: FileArchive, tint: 'text-warning bg-warning-soft', label: 'ZIP archive', group: 'archives' },
}

const FALLBACK: Kind = { icon: File, tint: 'text-muted bg-sand', label: 'File', group: 'other' }

export const fileKind = (name: string): Kind => KINDS[extOf(name)] ?? FALLBACK

export const TYPE_FILTERS = [
  { value: '', label: 'All types' },
  { value: 'pdf', label: 'PDF' },
  { value: 'images', label: 'Images' },
  { value: 'documents', label: 'Documents' },
  { value: 'spreadsheets', label: 'Spreadsheets' },
  { value: 'archives', label: 'Archives' },
  { value: 'text', label: 'Text' },
]
