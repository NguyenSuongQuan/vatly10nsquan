/* ==================== CURRICULUM VL10 PROMAX v8 (PPCT 2026-2027 - THPT SO 2 QUANG TRUNG) ==================== */
window.VL10_SEMESTERS = [
  { id: 'ALL',  label: '🌐 Toàn năm Vật lí 10', short: 'Tất cả' },
  { id: 'HK1',  label: '📘 Học kì I (Chương I–III)', short: 'Học kì I' },
  { id: 'HK2',  label: '📗 Học kì II (Chương III–VII)', short: 'Học kì II' },
  { id: 'CDLC', label: '🌟 Chuyên đề lựa chọn (10.1–10.3)', short: 'Chuyên đề' }
];

window.DEFAULT_LESSONS = [
  /* ===== HỌC KÌ I (Giữ nguyên mã L1–L8 tương thích 100% kho 1.143 câu hiện có) ===== */
  {
    id: 'L1', semester: 'HK1', _order: 1, weeks: 'Tuần 1–2', visible: true,
    chapter: 'Chương I: Mở đầu',
    name: 'Bài 1–3: Làm quen Vật lí học, An toàn PTN & Sai số phép đo',
    stemProject: 'Thiết kế Infographic/Poster An toàn phòng thí nghiệm & Bảng tính xử lí sai số',
    nlsCodes: '1.1.NC1a, 1.1.NC1b, 1.2.NC1a, 1.3.NC1a, 3.1.NC1a, 5.3.NC1a, 6.3.NC1a',
    keywords: ['bài 1', 'bài 2', 'bài 3', 'mở đầu', 'làm quen', 'an toàn', 'sai số', 'phép đo', 'đơn vị si', 'l1']
  },
  {
    id: 'L2', semester: 'HK1', _order: 2, weeks: 'Tuần 3–6', visible: true,
    chapter: 'Chương II: Động học',
    name: 'Bài 4–7: Độ dịch chuyển, Vận tốc, TH Đo tốc độ & Đồ thị d–t',
    stemProject: 'STEM: Thiết bị đo tốc độ chuyển động của vật (PASCO/SPARKvue)',
    nlsCodes: '1.2.NC1b, 1.3.NC1b, 2.4.NC1a, 3.1.NC1a, 5.1.NC1a, 5.2.NC1b, 5.3.NC1b',
    keywords: ['bài 4', 'bài 5', 'bài 6', 'bài 7', 'độ dịch chuyển', 'quãng đường', 'tốc độ', 'vận tốc', 'cộng vận tốc', 'đồ thị d', 'l2']
  },
  {
    id: 'L3', semester: 'HK1', _order: 3, weeks: 'Tuần 6–8', visible: true,
    chapter: 'Chương II: Động học',
    name: 'Bài 8–10: Gia tốc, CĐ thẳng biến đổi đều, Rơi tự do & Đồ thị v–t',
    stemProject: 'STEM: Chế tạo thiết bị đo gia tốc rơi tự do (Curve fit SPARKvue)',
    nlsCodes: '1.2.NC1b, 1.3.NC1a, 1.3.NC1b, 5.1.NC1a, 5.2.NC1b, 5.3.NC1a',
    keywords: ['bài 8', 'bài 9', 'bài 10', 'gia tốc', 'biến đổi đều', 'rơi tự do', 'đồ thị v', 'l3']
  },
  {
    id: 'L4', semester: 'HK1', _order: 4, weeks: 'Tuần 10', visible: true,
    chapter: 'Chương II: Động học',
    name: 'Bài 11: Thực hành đo gia tốc rơi tự do',
    stemProject: 'Xử lí số liệu thực nghiệm đo g trên Excel/SPARKvue (Đồ thị s – t²)',
    nlsCodes: '1.1.NC1b, 2.2.NC1a, 3.1.NC1a, 5.3.NC1a',
    keywords: ['bài 11', 'thực hành đo gia tốc rơi tự do', 'cổng quang', 'đồng hồ hiện số', 'l4']
  },
  {
    id: 'L5', semester: 'HK1', _order: 5, weeks: 'Tuần 11', visible: true,
    chapter: 'Chương II: Động học',
    name: 'Bài 12: Chuyển động ném (Ném ngang & Ném xiên)',
    stemProject: 'STEM: Chế tạo thiết bị ném vật đạt tầm xa tối đa (Phân tích Video Tracker)',
    nlsCodes: '2.4.NC1a, 3.2.NC1a, 5.3.NC1a, 5.3.NC1b',
    keywords: ['bài 12', 'chuyển động ném', 'ném ngang', 'ném xiên', 'tầm xa', 'tầm cao', 'parabol', 'l5']
  },
  {
    id: 'L6', semester: 'HK1', _order: 6, weeks: 'Tuần 12', visible: true,
    chapter: 'Chương III: Động lực học',
    name: 'Bài 13: Tổng hợp & phân tích lực – Cân bằng lực',
    stemProject: 'Thí nghiệm tổng hợp lực đồng quy & lực song song',
    nlsCodes: '1.1.NC1b, 1.3.NC1a, 2.4.NC1a, 3.1.NC1a, 5.2.NC1b',
    keywords: ['bài 13', 'tổng hợp lực', 'phân tích lực', 'cân bằng lực', 'hình bình hành', 'l6']
  },
  {
    id: 'L7', semester: 'HK1', _order: 7, weeks: 'Tuần 13–15', visible: true,
    chapter: 'Chương III: Động lực học',
    name: 'Bài 14–16: Ba định luật Newton',
    stemProject: 'STEM: Thiết bị cảnh báo va chạm giao thông (2 xe PASCO đo F–a & F₁₂ = -F₂₁)',
    nlsCodes: '1.2.NC1b, 1.3.NC1a, 2.4.NC1a, 5.2.NC1b, 5.3.NC1a, 5.3.NC1b',
    keywords: ['bài 14', 'bài 15', 'bài 16', 'định luật newton', 'newton', 'quán tính', 'phản lực', 'l7']
  },
  {
    id: 'L8', semester: 'HK1', _order: 8, weeks: 'Tuần 15–18', visible: true,
    chapter: 'Chương III: Động lực học',
    name: 'Bài 17–20: Trọng lực, Lực căng, Ma sát, Lực cản–nâng & BT Động lực học',
    stemProject: 'STEM: Ma sát trong giao thông & Chế tạo mô hình ô tô hiệu suất cao',
    nlsCodes: '1.1.NC1a, 1.3.NC1a, 3.1.NC1a, 3.3.NC1a, 5.3.NC1a, 5.3.NC1b, 5.4.NC1c',
    keywords: ['bài 17', 'bài 18', 'bài 19', 'bài 20', 'trọng lực', 'lực căng', 'ma sát', 'lực cản', 'lực nâng', 'archimedes', 'động lực học', 'l8']
  },

  /* ===== HỌC KÌ II (Mở rộng trọn bộ PPCT 2026–2027) ===== */
  {
    id: 'L9', semester: 'HK2', _order: 9, weeks: 'Tuần 19–20', visible: true,
    chapter: 'Chương III: Động lực học (tiếp)',
    name: 'Bài 21–22: Moment lực, Cân bằng vật rắn & TH Tổng hợp lực',
    stemProject: 'STEM: Chế tạo mô hình cây cầu cân bằng (GeoGebra & Bộ TN Moment)',
    nlsCodes: '1.3.NC1a, 3.1.NC1a, 3.2.NC1a, 4.2.NC1a, 5.1.NC1a, 5.3.NC1a, 5.3.NC1b',
    keywords: ['bài 21', 'bài 22', 'moment', 'momen', 'ngẫu lực', 'vật rắn', 'thực hành tổng hợp lực', 'cánh tay đòn', 'l9']
  },
  {
    id: 'L10', semester: 'HK2', _order: 10, weeks: 'Tuần 21–22', visible: true,
    chapter: 'Chương IV: Công. Năng lượng. Công suất',
    name: 'Bài 23–24: Năng lượng, Công cơ học & Công suất',
    stemProject: 'STEM: Thiết kế & thử nghiệm máy bơm trục vít Archimedes (Tích phân F–x SPARKvue)',
    nlsCodes: '1.1.NC1b, 2.4.NC1a, 5.1.NC1b, 5.2.NC1b, 5.3.NC1a, 5.3.NC1b',
    keywords: ['bài 23', 'bài 24', 'năng lượng', 'công cơ học', 'công suất', 'jun', 'oát', 'l10']
  },
  {
    id: 'L11', semester: 'HK2', _order: 11, weeks: 'Tuần 23–27', visible: true,
    chapter: 'Chương IV: Công. Năng lượng. Công suất',
    name: 'Bài 25–27: Động năng, Thế năng, Bảo toàn cơ năng & Hiệu suất',
    stemProject: 'STEM: Thiết kế và chế tạo xe thế năng (Đồ thị Wđ, Wt, W trên SPARKvue)',
    nlsCodes: '1.1.NC1c, 1.2.NC1a, 2.1.NC1a, 3.3.NC1a, 3.4.NC1a, 4.4.NC1a, 5.3.NC1a',
    keywords: ['bài 25', 'bài 26', 'bài 27', 'động năng', 'thế năng', 'cơ năng', 'bảo toàn cơ năng', 'hiệu suất', 'l11']
  },
  {
    id: 'L12', semester: 'HK2', _order: 12, weeks: 'Tuần 28–30', visible: true,
    chapter: 'Chương V: Động lượng',
    name: 'Bài 28–30: Động lượng, Bảo toàn động lượng & TH Va chạm',
    stemProject: 'STEM: Mô hình xe phản lực (2 Xe PASCO tại Phòng STEM đo xung lượng & va chạm)',
    nlsCodes: '1.3.NC1a, 1.3.NC1b, 2.4.NC1a, 3.1.NC1a, 3.3.NC1a, 3.4.NC1a, 4.2.NC1a, 5.2.NC1b, 5.3.NC1a',
    keywords: ['bài 28', 'bài 29', 'bài 30', 'động lượng', 'xung lượng', 'bảo toàn động lượng', 'va chạm', 'phản lực', 'l12']
  },
  {
    id: 'L13', semester: 'HK2', _order: 13, weeks: 'Tuần 31–32', visible: true,
    chapter: 'Chương VI: Chuyển động tròn',
    name: 'Bài 31–32: Động học CĐ tròn đều, Gia tốc & Lực hướng tâm',
    stemProject: 'Phân tích video xe vào khúc cua & mô hình lực hướng tâm an toàn giao thông',
    nlsCodes: '1.1.NC1a, 1.1.NC1b, 1.2.NC1b, 2.1.NC1a, 3.3.NC1a, 4.1.NC1c, 4.2.NC1a, 5.3.NC1a',
    keywords: ['bài 31', 'bài 32', 'chuyển động tròn', 'tròn đều', 'tốc độ góc', 'chu kì', 'tần số', 'hướng tâm', 'l13']
  },
  {
    id: 'L14', semester: 'HK2', _order: 14, weeks: 'Tuần 33–35', visible: true,
    chapter: 'Chương VII: Biến dạng vật rắn & Chất lưu',
    name: 'Bài 33–34: Biến dạng vật rắn (Hooke), Khối lượng riêng & Áp suất chất lỏng',
    stemProject: 'STEM: Súng bắn bóng lò xo (Slope F–Δl) & Bơm nước cầm tay mini',
    nlsCodes: '1.1.NC1b, 1.2.NC1a, 1.3.NC1b, 5.2.NC1b, 5.3.NC1a',
    keywords: ['bài 33', 'bài 34', 'biến dạng', 'đàn hồi', 'lò xo', 'hooke', 'độ cứng', 'khối lượng riêng', 'áp suất chất lỏng', 'l14']
  },

  /* ===== CHUYÊN ĐỀ LỰA CHỌN VẬT LÍ 10 ===== */
  {
    id: 'CD1', semester: 'CDLC', _order: 15, weeks: 'Tuần 1–10', visible: true,
    chapter: 'Chuyên đề 10.1',
    name: 'CĐ 10.1: Vật lí trong một số ngành nghề',
    stemProject: 'Dự án thuyết trình số & Infographic hướng nghiệp (Nano, Laser, Y học, Kĩ thuật)',
    nlsCodes: '1.1.NC1b, 1.1.NC1d, 2.4.NC1a, 3.1.NC1a, 3.2.NC1a, 3.3.NC1a, 5.4.NC1c',
    keywords: ['chuyên đề 1', '10.1', 'ngành nghề', 'lịch sử vật lí', 'ứng dụng vật lí', 'cd1']
  },
  {
    id: 'CD2', semester: 'CDLC', _order: 16, weeks: 'Tuần 11–20', visible: true,
    chapter: 'Chuyên đề 10.2',
    name: 'CĐ 10.2: Trái Đất và bầu trời (Phương hướng, Thiên thể, Nhật–Nguyệt thực)',
    stemProject: 'Quan sát bầu trời trên Stellarium / Solar System Scope & Chế tạo đồng hồ Mặt Trời',
    nlsCodes: '1.1.NC1c, 5.2.NC1b, 5.3.NC1b, 6.1.NC1a',
    keywords: ['chuyên đề 2', '10.2', 'trái đất', 'bầu trời', 'phương hướng', 'thiên thể', 'nhật thực', 'nguyệt thực', 'thủy triều', 'stellarium', 'cd2']
  },
  {
    id: 'CD3', semester: 'CDLC', _order: 17, weeks: 'Tuần 21–35', visible: true,
    chapter: 'Chuyên đề 10.3',
    name: 'CĐ 10.3: Vật lí với giáo dục bảo vệ môi trường & Năng lượng tái tạo',
    stemProject: 'Mô hình Pin mặt trời, Turbine gió & Chiến dịch giảm rác thải điện tử',
    nlsCodes: '1.2.NC1b, 2.2.NC1a, 2.3.NC1a, 3.1.NC1b, 4.4.NC1a, 4.4.NC1c, 5.2.NC1a, 5.3.NC1a',
    keywords: ['chuyên đề 3', '10.3', 'bảo vệ môi trường', 'ô nhiễm', 'năng lượng tái tạo', 'pin mặt trời', 'điện gió', 'cd3']
  }
];