# Báo Cáo Tổng Quan Hệ Thống Quản Trị Hợp Đồng (ERP-AM)

> **Ngày cập nhật:** 26/11/2026  
> **Mức độ hoàn thiện:** **~85–90% cho vận hành nội bộ** — Hệ thống đã chạy dữ liệu thật, bỏ hoàn toàn dữ liệu giả lập, sẵn sàng để đội AM, PM, Kế toán và Ban Giám Đốc bắt đầu sử dụng thử nghiệm thực tế.

---

## 1. Hệ Thống Hiện Tại Đã Làm Được Gì Cho AM & Công Ty?

Toàn bộ vòng đời một dự án từ lúc **ký hợp đồng → triển khai → thu tiền → đóng dự án** đã được đưa lên hệ thống theo 7 nhóm chức năng chính:

```mermaid
flowchart LR
    B1["1. Tạo Khách hàng<br/>& Hợp đồng mới"] --> B2["2. Kiểm tra điều kiện<br/>& Khởi động dự án"]
    B2 --> B3["3. Theo dõi ngày công<br/>theo từng Mốc"]
    B3 --> B4["4. Xử lý Phát sinh<br/>& Hỗ trợ 0đ"]
    B3 --> B5["5. Nghiệm thu Mốc<br/>& Chia thưởng 50/50"]
    B5 --> B6["6. Thu tiền, Xuất VAT<br/>& Chi phí AM"]
    B6 --> B7["7. Bàn giao &<br/>Đóng dự án"]
```

### ① Phân quyền rõ ràng & Bảo mật số liệu tài chính
- Hệ thống chia **5 vai trò rõ ràng**: Ban Giám Đốc (BOD), Quản trị hệ thống, Kế toán, AM và PM.
- **Bảo mật giá tiền:** Tài khoản **PM** tự động bị ẩn toàn bộ giá trị hợp đồng, hạn mức tiền nội bộ, chi phí cố định, hoa hồng Sale và tiền thưởng. Tài khoản **AM / BOD** có thêm nút **Ẩn / Hiện giá tiền** bằng 1 cú bấm để yên tâm chia sẻ màn hình khi họp với team kỹ thuật hoặc khách hàng.
- **An toàn tài khoản:** Bắt buộc đăng nhập bằng tài khoản thật, tự khóa tạm khi nhập sai mật khẩu nhiều lần, tự ghi lại lịch sử mọi thay đổi quan trọng về tiền và ngày công.

### ② Quản lý Khách hàng & Khởi tạo Hợp đồng mới (dạng 3 bước gọn gàng)
- Lưu danh bạ Khách hàng doanh nghiệp (Mã số thuế, đầu mối Kỹ thuật, đầu mối Kế toán) và gom toàn bộ hợp đồng theo từng khách hàng.
- **Màn hình tạo hợp đồng mới đã được rút gọn thành 3 bước rõ ràng** (không còn bị rối và không phải kéo ngang):
  - **Bước 1:** Điền thông tin khách hàng, mã hợp đồng, PM phụ trách, thời gian dự kiến, link Google Drive và đính kèm file hợp đồng / SRS.
  - **Bước 2:** Nhập thông số tài chính theo **%** (*Chi phí cố định %, Hoa hồng Sale %, Quỹ rủi ro %, Thuế VAT % tùy theo từng hợp đồng*) và chia các **Mốc bàn giao kỹ thuật** (gộp gọn 1 cột *Estimate* duy nhất thay vì tách lập trình và bàn giao).
  - **Bước 3:** Chia các **Đợt thanh toán** (liên kết 1 hoặc nhiều mốc) và rà soát nhanh **4 điều kiện trước khi chạy dự án**.

### ③ Kiểm soát 4 chỉ số ngày công & Quỹ thưởng 50/50
- Mọi dự án và từng mốc bàn giao đều theo dõi minh bạch **4 chỉ số**:
  1. **Trần tối đa (Limit)** — hạn mức ngày công công ty cấp theo ngân sách.
  2. **Mức giao PM (Target)** — mức AM nén tiến độ để tạo vùng đệm an toàn.
  3. **PM ước tính (Estimate)** — dự toán công thực hiện (đã bao gồm bàn giao).
  4. **Thực tế tiêu (Real)** — ngày công thực tế cộng dồn qua các kỳ cập nhật.
- **Tự tính thưởng & dự phòng 50/50:** Khi hoàn thành mốc ít tốn công hơn Trần tối đa (`Real < Limit`), hệ thống tự tách **50% đưa vào Quỹ dự phòng rủi ro** cho các mốc sau và **50% vào Quỹ thưởng đội dự án** (tự mở khóa chi thưởng khi mốc xong **và** khách đã thanh toán đợt liên kết).
- Hỗ trợ **Mở lại Mốc (Reopen)** nếu phát sinh sửa lỗi sau UAT, và tự đánh dấu cần đối trừ nếu mốc đó đã chi thưởng trước đó.

### ④ Kiểm soát Phát sinh thu phí & Sổ bằng chứng Hỗ trợ 0đ
- Tách bạch rõ **Hỗ trợ 0đ** (theo dõi cột riêng, giới hạn tối đa **1 ngày công/mốc**, không làm ảnh hưởng đến quỹ thưởng của team) và **Phụ lục thu phí** (khi duyệt sẽ tự cộng thêm ngày công, cộng giá trị hợp đồng và tự áp đúng mức thuế VAT của hợp đồng).
- Trên Trang chủ có sẵn **Sổ Hỗ trợ 0đ** giúp AM sao chép nhanh bằng chứng các lần hỗ trợ miễn phí của từng khách hàng để làm căn cứ thương lượng ký phụ lục.

### ⑤ Bảng việc hàng ngày cho AM & Quản lý công nợ, VAT, chi phí công tác
- **Trang chủ tổng quan:** Tự động nhắc việc hàng ngày cho AM (*dự án quá hạn cập nhật ngày công, đợt thanh toán cần đòi tiền/xuất VAT, dự án vượt mức cảnh báo, hồ sơ chưa đủ điều kiện khởi động*).
- **Tài chính & VAT:** Theo dõi lịch thu tiền, trạng thái xuất hóa đơn VAT, tự động đánh dấu **Quá hạn** khi trễ ngày thanh toán, và bảng quyết toán thưởng 50%.
- **Chi phí công tác AM:** Ghi nhận các khoản chi phát sinh (taxi, ship hồ sơ, tiếp khách, in ấn...) theo từng dự án, đối soát tự động với quỹ tạm ứng để Kế toán duyệt hoàn ứng.
- **Giao diện trực quan:** Toàn bộ tiêu đề của từng khối công việc lớn trên tất cả các màn hình đã có màu nền nổi bật giúp AM lướt mắt nhận diện nhanh.

---

## 2. Những Điểm Cần Tinh Chỉnh Về Quy Trình (Logic Nghiệp Vụ)

Để hệ thống vận hành trơn tru và khớp 100% với thực tế làm việc của AM & Kế toán, có **7 điểm quy trình** cần hoàn thiện trong vài ngày tới:

| Ưu tiên | Điểm cần chỉnh sửa / bổ sung | Lý do & Lợi ích cho AM / Kế toán |
| :---: | :--- | :--- |
| 🔴 **Làm ngay** | **Chốt cách tính Quỹ nội bộ (Trước VAT hay Sau VAT)** | Hiện quỹ ngày công nội bộ (`Credit Y`) và các khoản `%` khấu trừ đang tính trên tổng tiền **gồm cả VAT**. Cần Ban Giám Đốc chốt: nên tính trên doanh thu **Trước VAT** (vì VAT là tiền nộp Nhà nước) hay giữ nguyên như hiện tại. |
| 🔴 **Làm ngay** | **Tự động tính ngay `Limit` và `Target` khi AM gõ tiền cho từng Mốc** | Hiện khi AM gõ tiền phân bổ ở màn hình tạo hợp đồng, hệ thống chỉ đổi Đơn giá ngày công chứ chưa tự chia lại số ngày `Limit/Target` ngay (phải bấm thêm nút *"Chia lại Limit theo tiền"*). Cần làm tự động 2 chiều để AM nhập nhanh hơn. |
| 🔴 **Làm ngay** | **Thay toàn bộ tên nhân sự mẫu bằng danh sách nhân sự thật** | Một số ô chọn PM / người phụ trách vẫn đang hiện tên ví dụ cũ (*Chị Giang, Thảo AM, Anh Du...*). Cần lấy trực tiếp từ danh sách tài khoản thật của công ty. |
| 🔴 **Làm ngay** | **Lưu thật khoản "Tiền tạm ứng AM" & cho đính kèm ảnh hóa đơn** | Ở mục *Chi phí AM*, nút cập nhật tiền công ty tạm ứng hiện mới là giao diện chờ (chưa lưu vào sổ), và AM chưa tải được ảnh hóa đơn/biên lai lên để Kế toán đối chiếu trước khi duyệt hoàn ứng. |
| 🔴 **Làm ngay** | **Đồng bộ điều kiện Khởi động dự án sau khi gộp cột `Estimate`** | Đảm bảo hệ thống tự nhận diện đạt điều kiện dự toán bàn giao sau khi đã gộp cột *Estimate*, đồng thời chốt rõ với BOD: có bắt buộc 100% khách phải chuyển tạm ứng Đợt 1 mới được chạy dự án hay cho phép BOD duyệt chạy trước. |
| 🟠 **Sớm bổ sung** | **Hoàn thiện nút Từ chối / Sửa báo giá cho yêu cầu Phát sinh** | Hiện ở màn hình chi tiết mốc mới chỉ có nút **Duyệt phụ lục**, chưa có nút **Từ chối** (kèm lý do) hoặc **Sửa lại giá báo khách** khi thương lượng thay đổi. |
| 🟠 **Sớm bổ sung** | **Cho phép sửa khi lỡ nhập nhầm (nhật ký ngày công & thông số trước khi chạy dự án)** | Bổ sung thao tác điều chỉnh có ghi lý do nếu PM lỡ ghi nhầm số ngày công, và cho phép AM/BOD sửa lại `%` chi phí hoặc lịch thanh toán trong lúc dự án chưa bắt đầu chạy. |

---

## 3. Những Nâng Cấp Giao Diện & Trải Nghiệm (UI/UX) Giúp AM Dễ Dùng Hơn

1. **Làm sạch màn hình Tạo hợp đồng mới:**
   - Hiện khi mở tạo hợp đồng mới, hệ thống đang điền sẵn tên dự án ví dụ và file mẫu ảo — dễ khiến AM bấm nhầm gửi dữ liệu mẫu. Sẽ đổi sang **form trống gọn gàng** (có thêm 1 nút nhỏ *"Điền thử dữ liệu mẫu"* khi cần hướng dẫn nhân sự mới).
   - Bổ sung hộp **Tóm tắt rà soát nhanh** ở cuối Bước 3 trước khi bấm Lưu, và cảnh báo nếu AM lỡ bấm thoát khi đang nhập dở.
2. **Sắp xếp lại màn hình Chi tiết Hợp đồng thành 4 Tab gọn gàng:**
   - Hiện màn hình chi tiết hợp đồng hơi nhiều nút chức năng dồn ở phần đầu. Sẽ chia gọn thành 4 tab rõ ràng để AM dễ tìm mọi thông tin của 1 dự án tại cùng 1 chỗ:
     - **Tab 1:** Tiến độ Mốc bàn giao & 4 chỉ số
     - **Tab 2:** Danh sách Phát sinh thu phí & Hỗ trợ 0đ
     - **Tab 3:** Lịch thanh toán, VAT & Thưởng 50% của dự án
     - **Tab 4:** Hồ sơ, File hợp đồng/SRS (xem và tải lại trực tiếp) & Lịch sử
3. **Chống bấm nhầm cho các thao tác quan trọng:**
   - Thêm hộp thoại hỏi xác nhận rõ số tiền / số ngày công trước khi thực hiện các nút quan trọng như: *Chốt hoàn thành Mốc*, *Xác nhận khách đã thanh toán*, *Xác nhận đã chi thưởng 50%*, *Đóng dự án*.
4. **Menu thông minh hơn & Dễ tìm kiếm hơn:**
   - Ẩn 2 mục *Tài chính & VAT* và *Chi phí AM* khỏi thanh menu đối với tài khoản **PM** để giao diện của PM gọn và đúng việc.
   - Bổ sung **ô tìm kiếm nhanh** trên thanh tiêu đề để AM gõ mã hợp đồng hoặc tên khách hàng là mở ngay được dự án.
   - Đồng bộ toàn bộ ngày tháng sang chuẩn Việt Nam **`DD/MM/YYYY`** (ví dụ `25/11/2026`).
5. **Đồng bộ "Việc nhắc riêng của AM" trên nhiều thiết bị & Xuất file báo cáo:**
   - Hiện danh sách việc tự nhắc ở Trang chủ mới lưu tạm trên máy tính đang ngồi (đổi máy sẽ không thấy) → sẽ chuyển lên lưu chung trên hệ thống công ty.
   - Bổ sung nút **Xuất file Excel/CSV** tại các mục *Dự án*, *Tài chính & VAT* và *Chi phí AM* để Kế toán và Ban Giám Đốc tổng hợp cuối tháng.

---

## 4. Kế Hoạch Hoàn Thiện Đề Xuất (Trong 4–5 Ngày Tới)

| Thời gian | Đầu việc trọng tâm | Kết quả AM & Công ty nhận được |
| :--- | :--- | :--- |
| **Ngày 1** | Chốt công thức tính Quỹ nội bộ (trước/sau VAT), bật tự tính 2 chiều Limit/Target khi gõ tiền, đồng bộ điều kiện khởi động dự án | Số liệu tài chính chuẩn xác 100%, AM nhập hợp đồng mới cực nhanh |
| **Ngày 2** | Đổi sang danh sách nhân sự thật, làm sạch form tạo hợp đồng, nối file đính kèm HĐ vào chi tiết dự án, bật lưu thật Tiền tạm ứng AM & ảnh hóa đơn | 100% dữ liệu thật, không còn tên/file mẫu, Kế toán đối soát chi phí AM có đủ hóa đơn |
| **Ngày 3** | Chia 4 Tab gọn trong Chi tiết hợp đồng, thêm nút Từ chối/Sửa phát sinh, ẩn menu tài chính với PM, thêm hộp thoại xác nhận chống bấm nhầm, chuẩn hóa ngày `DD/MM/YYYY` | Giao diện sạch, rõ ràng, dễ làm quen ngay từ lần đầu dùng |
| **Ngày 4** | Lưu "Việc nhắc riêng của AM" lên hệ thống chung, cho phép sửa thông số khi chưa chạy dự án & sửa nhầm ngày công có lý do, thêm nút xuất báo cáo Excel/CSV | Dùng được mọi máy tính, linh hoạt xử lý sai sót, đối soát cuối tháng nhanh |
| **Ngày 5** | Thiết lập sao lưu dữ liệu tự động hàng đêm, tạo tài khoản chính thức cho BOD / Kế toán / AM / PM và cài nhắc việc tự động buổi sáng (Telegram / Zalo / Email) | Chính thức đưa vào vận hành ổn định cho toàn đội |
