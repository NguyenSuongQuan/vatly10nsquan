/* ==================== DEFAULT LABS CATALOG v8 (OPEN LAB STUDIO — ADMIN CRUD) ====================
 * Các chế độ nạp Lab (mode):
 *  - 'builtin'    : Chạy động cơ Canvas tích hợp sẵn (Lab 1, 2, 3 HK1)
 *  - 'file_url'   : Nạp tệp HTML5/3D viết riêng trong ./assets/labs/*.html hoặc link ngoài (PhET, Stellarium, GeoGebra)
 *  - 'inline_html': Mã nguồn HTML/CSS/JS hoàn chỉnh do Admin tải lên/dán trực tiếp trong CMS (lưu tách tại cms_lab_code/{id})
 */
window.DEFAULT_LABS = [
  {
    id: 'LAB_01_GRAPHS',
    _order: 1,
    semester: 'HK1',
    lessonId: 'L3',
    icon: '📈',
    title: 'Lab 1: Đồ thị d–t, v–t & Trục chuyển động Ox',
    mode: 'builtin',
    builtinSlot: 1,
    url: '',
    heightPx: 540,
    enabled: true,
    stemTag: 'PASCO / SPARKvue',
    pascoNote: 'Đối chiếu trực tiếp đồ thị vận tốc – thời gian và diện tích hình phẳng (quãng đường vs độ dịch chuyển) như khi kéo xe PASCO trên đường ray.',
    inquirySteps: [
      'Dự đoán: Khi v₀ > 0 và a < 0, tại thời điểm đồ thị v–t cắt trục Ot thì vật đang làm gì trên trục Ox?',
      'Thí nghiệm: Chọn mẫu "Đổi chiều" và "Bẫy a<0, v<0", chạy mô phỏng để so sánh S₊ − S₋ (độ dịch chuyển d) với S₊ + S₋ (quãng đường s).',
      'Kết luận: Chuyển động nhanh dần hay chậm dần phụ thuộc dấu của tích a·v, không phụ thuộc riêng dấu của a.'
    ]
  },
  {
    id: 'LAB_02_PROJECTILE',
    _order: 2,
    semester: 'HK1',
    lessonId: 'L5',
    icon: '🏹',
    title: 'Lab 2: Chuyển động Ném 2D (Lực cản RK2 & Bắn bia)',
    mode: 'builtin',
    builtinSlot: 2,
    url: '',
    heightPx: 540,
    enabled: true,
    stemTag: 'STEM Thiết bị ném tầm xa',
    pascoNote: 'Kiểm chứng tính độc lập hai phương (bi ném ngang chạm đất cùng lúc bi rơi tự do) và hiệu ứng lực cản không khí tỉ lệ v² (tích phân RK2).',
    inquirySteps: [
      'Dự đoán: So sánh thời gian chạm đất của bi ném ngang và bi rơi tự do từ cùng độ cao h = 25 m.',
      'Thí nghiệm: Bật "30° vs 60°" khi tắt và khi bật lực cản không khí; thử thách tính v₀, α để bắn trúng bia (+15 XP).',
      'Kết luận: Trong chân không hai góc phụ nhau cho cùng tầm xa L và cực đại tại 45°; khi có lực cản, góc tối ưu nhỏ hơn 45°.'
    ]
  },
  {
    id: 'LAB_03_FBD_FRICTION',
    _order: 3,
    semester: 'HK1',
    lessonId: 'L8',
    icon: '⚖️',
    title: 'Lab 3: Sơ đồ lực FBD & Chuyển pha Ma sát',
    mode: 'builtin',
    builtinSlot: 3,
    url: '',
    heightPx: 540,
    enabled: true,
    stemTag: 'STEM Ma sát giao thông',
    pascoNote: 'Mô phỏng đồng thời sơ đồ lực tự do (FBD) và đồ thị F_ms theo |F − Pₓ| tương tự cảm biến lực PASCO kéo khối gỗ.',
    inquirySteps: [
      'Dự đoán: Tăng dần lực kéo F từ 0 N trên sàn ngang, lực ma sát thay đổi ra sao trước và sau khi vật bắt đầu trượt?',
      'Thí nghiệm: Thử 3 chế độ Sàn ngang nghỉ, Trượt dốc 30° và Kéo lên dốc; quan sát bước nhảy giảm từ F_msn max xuống F_mst.',
      'Kết luận: Lực ma sát nghỉ tự điều chỉnh để cân bằng ngoại lực (≤ μₙN); khi trượt, F_mst = μₜN không phụ thuộc diện tích tiếp xúc.'
    ]
  },
  {
    id: 'LAB_04_MOMENT',
    _order: 4,
    semester: 'HK2',
    lessonId: 'L9',
    icon: '🌉',
    title: 'Lab 4: Quy tắc Moment lực & Cây cầu cân bằng',
    mode: 'file_url',
    url: './assets/labs/lab-template-sdk.html',
    heightPx: 560,
    enabled: false,
    stemTag: 'STEM Cây cầu cân bằng',
    pascoNote: 'Kiểm chứng điều kiện cân bằng vật rắn có trục quay cố định: ΣM_cùng chiều = ΣM_ngược chiều với M = F·d.',
    inquirySteps: [
      'Dự đoán: Khi tăng khoảng cách cánh tay đòn d lên gấp đôi thì cần lực F bằng bao nhiêu để thanh đòn cân bằng?',
      'Thí nghiệm: Thay đổi vị trí và khối lượng các quả nặng hai bên trục quay O, đo góc nghiêng khi lực đặt xiên.',
      'Kết luận: Muốn vật rắn cân bằng không quay, tổng moment làm quay theo hai chiều ngược nhau phải bằng nhau.'
    ]
  },
  {
    id: 'LAB_05_ENERGY',
    _order: 5,
    semester: 'HK2',
    lessonId: 'L11',
    icon: '⚡',
    title: 'Lab 5: Công cơ học (∫Fdx) & Bảo toàn Cơ năng',
    mode: 'file_url',
    url: './assets/labs/lab-template-sdk.html',
    heightPx: 560,
    enabled: false,
    stemTag: 'STEM Xe thế năng',
    pascoNote: 'Vẽ đồng thời 3 đường đồ thị Wđ(t), Wt(t) và W(t) = Wđ + Wt theo phong cách SPARKvue; so sánh khi có và không có ma sát.',
    inquirySteps: [
      'Dự đoán: Khi vật trượt không ma sát trên máng cong, đường đồ thị Cơ năng W(t) có hình dạng gì?',
      'Thí nghiệm: Chạy mô phỏng với μ = 0 rồi tăng μ = 0,15; quan sát độ hụt cơ năng bằng công lực ma sát.',
      'Kết luận: Trong trường trọng lực không có lực cản, cơ năng bảo toàn; khi có ma sát, độ biến thiên cơ năng bằng công lực không thế.'
    ]
  },
  {
    id: 'LAB_06_MOMENTUM',
    _order: 6,
    semester: 'HK2',
    lessonId: 'L12',
    icon: '💥',
    title: 'Lab 6: Va chạm 1D (2 Xe PASCO) & Bảo toàn Động lượng',
    mode: 'file_url',
    url: './assets/labs/lab-template-sdk.html',
    heightPx: 560,
    enabled: false,
    stemTag: 'STEM Xe phản lực • P.STEM',
    pascoNote: 'Điều chỉnh m₁, m₂, v₁, v₂ và hệ số phục hồi e ∈ [0, 1] (va chạm mềm ↔ đàn hồi), kiểm chứng p₁ + p₂ = hằng số.',
    inquirySteps: [
      'Dự đoán: Trong va chạm mềm (hai xe dính vào nhau), động lượng có bảo toàn không? Động năng có bảo toàn không?',
      'Thí nghiệm: Đo tổng động lượng và tổng động năng trước/sau va chạm tại e = 0 và e = 1.',
      'Kết luận: Trong hệ kín, tổng vectơ động lượng luôn bảo toàn ở mọi loại va chạm; động năng chỉ bảo toàn khi va chạm đàn hồi.'
    ]
  },
  {
    id: 'LAB_07_CIRCULAR',
    _order: 7,
    semester: 'HK2',
    lessonId: 'L13',
    icon: '🎡',
    title: 'Lab 7: Chuyển động Tròn đều & An toàn Khúc cua',
    mode: 'file_url',
    url: './assets/labs/lab-template-sdk.html',
    heightPx: 560,
    enabled: false,
    stemTag: 'An toàn giao thông khúc cua',
    pascoNote: 'Trực quan hóa vectơ vận tốc tiếp tuyến, gia tốc hướng tâm a_ht = v²/R và điều kiện không trượt v ≤ √(μgR).',
    inquirySteps: [
      'Dự đoán: Khi xe tăng tốc độ v lên gấp đôi ở cùng một khúc cua bán kính R, lực hướng tâm cần thiết tăng mấy lần?',
      'Thí nghiệm: Tăng dần tốc độ v hoặc giảm hệ số ma sát μ (trời mưa đường trơn) đến khi xe văng khỏi quỹ đạo.',
      'Kết luận: Lực hướng tâm tỉ lệ với bình phương tốc độ (F_ht = mv²/R), vì vậy cần giảm tốc rõ rệt khi vào cua trời mưa.'
    ]
  },
  {
    id: 'LAB_08_HOOKE_FLUID',
    _order: 8,
    semester: 'HK2',
    lessonId: 'L14',
    icon: '🌀',
    title: 'Lab 8: Định luật Hooke (F–Δl) & Áp suất Chất lỏng',
    mode: 'file_url',
    url: './assets/labs/lab-template-sdk.html',
    heightPx: 560,
    enabled: false,
    stemTag: 'STEM Súng lò xo & Bơm nước',
    pascoNote: 'Hồi quy tuyến tính OLS đồ thị F theo Δl để tìm độ cứng k (độ dốc) và khảo sát áp suất p = p₀ + ρgh theo độ sâu.',
    inquirySteps: [
      'Dự đoán: Độ dốc (slope) của đường thẳng đồ thị F – Δl trong giới hạn đàn hồi biểu diễn đại lượng vật lí nào?',
      'Thí nghiệm: Treo lần lượt 5 mức quả nặng, ghi bảng số liệu F – Δl và kiểm tra tính tuyến tính qua hệ số R².',
      'Kết luận: Trong giới hạn đàn hồi, độ lớn lực đàn hồi tỉ lệ thuận với độ biến dạng: F_đh = k|Δl|.'
    ]
  }
];