/**
 * Định dạng ngày chuẩn Việt Nam (DD/MM/YYYY) an toàn múi giờ cho mọi bảng/thẻ hiển thị.
 * Lưu ý: Input `<input type="date">` vẫn giữ giá trị ISO `YYYY-MM-DD`.
 */

const ISO_DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/
const VN_DATE_ONLY = /^(\d{2})\/(\d{2})\/(\d{4})$/

export function formatDateVi(
  value?: string | Date | null,
  fallback = "—"
): string {
  if (!value) return fallback
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return fallback
    const dd = String(value.getDate()).padStart(2, "0")
    const mm = String(value.getMonth() + 1).padStart(2, "0")
    const yyyy = value.getFullYear()
    return `${dd}/${mm}/${yyyy}`
  }

  const trimmed = String(value).trim()
  if (!trimmed) return fallback

  const vnMatch = trimmed.match(VN_DATE_ONLY)
  if (vnMatch) return trimmed

  const isoMatch = trimmed.match(ISO_DATE_ONLY)
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`
  }

  // Trường hợp chuỗi kiểu "YYYY-MM-DD HH:mm" hoặc ISO timestamp
  const prefixMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})[T\s]/)
  if (trimmed.includes("T") || trimmed.endsWith("Z")) {
    const d = new Date(trimmed)
    if (!Number.isNaN(d.getTime())) {
      const dd = String(d.getDate()).padStart(2, "0")
      const mm = String(d.getMonth() + 1).padStart(2, "0")
      const yyyy = d.getFullYear()
      return `${dd}/${mm}/${yyyy}`
    }
  }
  if (prefixMatch) {
    return `${prefixMatch[3]}/${prefixMatch[2]}/${prefixMatch[1]}`
  }

  const parsed = new Date(trimmed)
  if (!Number.isNaN(parsed.getTime())) {
    const dd = String(parsed.getDate()).padStart(2, "0")
    const mm = String(parsed.getMonth() + 1).padStart(2, "0")
    const yyyy = parsed.getFullYear()
    return `${dd}/${mm}/${yyyy}`
  }

  return trimmed
}

export function formatDateTimeVi(
  value?: string | Date | null,
  fallback = "—"
): string {
  if (!value) return fallback
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return fallback
    const dd = String(value.getDate()).padStart(2, "0")
    const mm = String(value.getMonth() + 1).padStart(2, "0")
    const yyyy = value.getFullYear()
    const hh = String(value.getHours()).padStart(2, "0")
    const min = String(value.getMinutes()).padStart(2, "0")
    return `${dd}/${mm}/${yyyy} ${hh}:${min}`
  }

  const trimmed = String(value).trim()
  if (!trimmed) return fallback

  // "YYYY-MM-DD HH:mm"
  const plainDt = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}:\d{2})/)
  if (plainDt) {
    return `${plainDt[3]}/${plainDt[2]}/${plainDt[1]} ${plainDt[4]}`
  }

  // ISO date only -> chỉ hiện ngày
  if (ISO_DATE_ONLY.test(trimmed)) {
    return formatDateVi(trimmed, fallback)
  }

  const d = new Date(trimmed)
  if (!Number.isNaN(d.getTime())) {
    const dd = String(d.getDate()).padStart(2, "0")
    const mm = String(d.getMonth() + 1).padStart(2, "0")
    const yyyy = d.getFullYear()
    const hh = String(d.getHours()).padStart(2, "0")
    const min = String(d.getMinutes()).padStart(2, "0")
    return `${dd}/${mm}/${yyyy} ${hh}:${min}`
  }

  return trimmed
}
