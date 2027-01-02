<div align="center">
<img src="docs/icon-180.png" alt="" width="76" />

# Live Poker Ledger

Ghi kết quả chơi poker trực tiếp, xem lại từng ván và so sánh với All-in EV. Hỗ trợ Hold’em, Omaha và giải đấu.

**[Tải cho Android](https://github.com/HailiangLoo/live-poker-ledger/releases/latest/download/Live-Poker-Ledger-Android.apk) · [Mở trên iPhone](https://hailiangloo.github.io/live-poker-ledger/) · [Bản phát hành mới nhất](https://github.com/HailiangLoo/live-poker-ledger/releases/latest)**

[繁體中文](README.md) · [简体中文](README.zh-CN.md) · [English](README.en.md) · [Tiếng Việt](README.vi.md)

</div>

## Cài đặt

| Thiết bị | Cách dùng |
| --- | --- |
| Android | Trên Android 9 trở lên, tải [APK đã ký](https://github.com/HailiangLoo/live-poker-ledger/releases/latest/download/Live-Poker-Ledger-Android.apk) rồi mở để cài. Khi cập nhật, cài đè lên bản đang dùng, đừng gỡ bản cũ. |
| iPhone | Mở [trang cài đặt](https://hailiangloo.github.io/live-poker-ledger/) bằng Safari và thêm vào màn hình chính. Nên dùng iOS 17 trở lên. Không cần tải ZIP. |
| Máy tính | Mở [bản web](https://hailiangloo.github.io/live-poker-ledger/) rồi nhập bản sao lưu để xem lại trên màn hình lớn. Mỗi thiết bị có sổ riêng. |

### Thêm vào màn hình chính của iPhone

<img src="docs/install.png" alt="Quét mã bằng camera iPhone để mở trang cài đặt" width="144" align="right" />

1. Quét mã QR hoặc mở liên kết trên. Nếu đang trong ứng dụng nhắn tin, chuyển sang Safari.
2. Nhấn **Chia sẻ → Thêm vào MH chính**. Nếu không thấy, kéo xuống cuối trình đơn để sửa danh sách tác vụ.
3. Nếu có mục **Mở dưới dạng ứng dụng web**, hãy bật rồi nhấn **Thêm**.
4. Mở **Poker Ledger** từ biểu tượng vừa tạo khi có mạng. Chờ thông báo **Dùng được ngoại tuyến** trước khi bắt đầu ghi.

Hãy ghi buổi đầu tiên từ biểu tượng trên màn hình chính. Nếu đã ghi trong Safari, xuất bản sao ở đó rồi nhập vào ứng dụng vừa cài. Dữ liệu hai nơi không tự đồng bộ.

<br clear="right" />

## Lần đầu sử dụng

Nhấn bánh răng ở góc trên bên phải → **Ngôn ngữ · Language**. Có bốn lựa chọn gồm tiếng Việt, tiếng Anh, tiếng Trung giản thể và phồn thể. Máy dùng tiếng Việt sẽ mở bằng tiếng Việt nếu bạn chưa chọn ngôn ngữ. Các máy khác mặc định dùng tiếng Trung phồn thể. Đổi ngôn ngữ vẫn giữ đơn vị tiền, mốc sang ngày, biệt danh và ghi chú.

Khi sổ trống, phần **Hướng dẫn** có 12 buổi mẫu. Vào **Chi tiết** và chạm từng buổi để xem tiền thực nhận, phí và pot all-in. Trong **Xem lại ván**, dùng mũi tên để xem từng bước. Nhấn **Bắt đầu ghi** hoặc **＋** để ghi buổi đầu tiên. Dữ liệu mẫu không vào sổ hay bản sao lưu.

| Hướng dẫn | Chốt buổi | Xem lại ván |
| :--: | :--: | :--: |
| <img src="media/overview-vi.png" width="245" alt="Tổng quan với dữ liệu mẫu" /> | <img src="media/session-vi.png" width="245" alt="Ước tính thực nhận từ chip" /> | <img src="media/replay-vi.png" width="245" alt="Xem hành động ở river" /> |

Nếu đang dùng ứng dụng khác, hãy xuất dữ liệu và nhờ trợ lý AI chuyển sang [định dạng sổ](format/ledger.md) hoặc [định dạng ván bài](format/README.md). Trong cài đặt, chọn **Nhập dữ liệu**, chọn tệp JSON, kiểm tra số lượng rồi nhấn **Gộp dữ liệu**.

Bạn có thể [liên hệ nhà phát triển](https://github.com/HailiangLoo/live-poker-ledger/issues). Bài đăng công khai nên hãy che tên và số tiền trong ảnh, đừng đính kèm sổ cá nhân.

## Địa điểm và mức chơi

Chạm tên ở góc trên bên trái để chọn một địa điểm hoặc **Tất cả địa điểm**. Ứng dụng ghi nhớ lựa chọn này. Khi xem tất cả, kiểm tra tên địa điểm ở đầu trình đơn **＋** trước khi ghi. Đổi chế độ xem vẫn giữ buổi đang chơi ở bàn cũ. Danh sách người chơi dùng chung.

- Thêm địa điểm bằng tên để bắt đầu ghi giải đấu, Omaha và thu chi. Muốn ghi bàn tính giờ, chọn **Quản lý → Thêm mức**.
- Có thể sửa bốn mức mặc định của TS Tamsui hoặc thêm mức mới. Tùy chỉnh vốn, phí, chip ban đầu, thời lượng, số ván mỗi giờ, blind, BBA, ưu đãi, tỷ lệ trích quỹ và đơn vị làm tròn. Nếu trùng giá, đặt tên ngắn khác nhau.
- Có thể xóa địa điểm và mức tự tạo chưa từng dùng. Nếu đã có lịch sử hoặc bản nháp, hãy lưu trữ để ẩn khi tạo mới. Bạn vẫn có thể chốt buổi đang chơi. TS Tamsui luôn được giữ lại, các mức có sẵn có thể lưu trữ.
- Xem lịch sử ở **Tất cả địa điểm**. Khôi phục địa điểm trong trình chọn hoặc khôi phục mức ở phần quản lý. Khôi phục địa điểm không tự mở lại các mức đã lưu trữ.
- Thay đổi mặc định chỉ áp dụng cho buổi mới. Mục cũ chưa có địa điểm thuộc TS Tamsui. Mức tự tạo hỗ trợ ghi trên bàn và ghi tắt trên máy. Trò chuyện trực tuyến dùng cấu trúc TS ban đầu.
- Ghi nhầm địa điểm? Mở mục đó, chạm **Sửa** rồi chọn lại **Địa điểm** ở trên cùng. Áp dụng cho bàn tính giờ, giải đấu, Omaha và thu chi. Ván bài và ghi chú của buổi đó cũng chuyển theo. Tiền đã trả, thời gian và số thực nhận giữ nguyên. Nếu nơi mới chưa có mức giá đó, khi lưu sẽ tự thêm.

## Chọn mục trong nút ＋

| Nhu cầu | Chọn | Cách ghi |
| --- | --- | --- |
| Đã rời bàn | Ghi kết quả | Chọn mức và nhập thực nhận. Nếu hết chip, để trống cả chip cuối lẫn tiền nhận để ghi 0. |
| Đang chơi giữa chừng | Đang chơi | Có thể nhập thời gian còn lại trên đồng hồ tại phòng. Ghi all-in, mua thêm, ván bài và người cùng bàn. Kiểm tra thời lượng khi chốt. |
| Bắt đầu từ khi ngồi xuống | Ghi từ đầu | Chạm người chơi để ghi chú, nhấn giữ ghế để thêm người. Mở **Đếm vòng khi tới BB** và chạm mỗi lần đóng BB nếu muốn ước tính số ván. |
| Chốt PLO | Omaha | Mặc định PLO5, có thể đổi sang PLO4. Nhập vốn, phí, chip ban đầu, mua thêm và thực nhận. |
| Giải đấu | Giải đấu | Nhập vốn mua đầu, mua thêm, phí và tiền thưởng thực nhận. |
| Thu chi khác | Chi hoặc Thu | Chỉ nhập số dương. Chi tự trừ, thu tự cộng. Vẫn xem được giao dịch nạp/rút cũ. |

### Chốt buổi và tính phí

Chạm thời lượng để giữ nguyên giờ kết thúc và tính ngược giờ bắt đầu. Dùng nút ±5 phút để chỉnh. Đơn vị là **đô la Đài Loan (NT$)**. Ngày chơi mới bắt đầu lúc **08:00 giờ Đài Bắc**.

Bảng dưới là mặc định ban đầu của TS Tamsui. Mức tự tạo dùng quy tắc tại thời điểm bắt đầu buổi.

| Mua vào | Thời lượng | Chip đầu | Vốn | Phí thường | Trừ quỹ | Ước nhận một stack |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1.200 | 1 giờ 30 | 40.000 | 1.000 | 200 | 12 | 1.000 |
| 2.300 | 2 giờ | 50.000 | 2.000 | 300 | 23 | 2.000 |
| 6.600 | 2 giờ 30 | 100.000 | 6.000 | 600 | 66 | 5.900 |
| 11.000 | 3 giờ | 150.000 | 10.000 | 1.000 | 110 | 9.900 |

Mức **1.200** không có ante. Blind tăng mỗi 30 phút, lần lượt là 100/200, 200/300 và 300/400. Mức **6.600** mặc định thu 300 NT$ khi vào bàn hoặc mua thêm ở cấp 3 nếu đồng hồ còn tối đa 50 phút. Có thể sửa phí đã trả. Số liệu cũ giữ nguyên.

Với mức TS mặc định, lấy chip cuối nhân vốn rồi chia cho chip ban đầu. Trừ 1% giá mua vào cho quỹ thưởng, làm tròn đến hàng trăm và lấy tối thiểu 0. Ước tính chưa gồm thưởng ba hạng đầu. Bạn có thể lưu trước, sau đó vào **Chi tiết** để xác nhận hoặc sửa thực nhận. Đừng cộng thưởng lần nữa nếu đã tính trong thực nhận.

Omaha mặc định có số chip ban đầu bằng vốn, có thể sửa. Khoản trừ quỹ dựa trên vốn mua đầu cộng phí. Nếu để trống chip ban đầu, hãy nhập tiền nhận trực tiếp. EV all-in khi đó chỉ hiển thị bằng chip.

### Tự ghi từ CLB (Android, TS Tamsui)

Từ bản 1.0.13, Android có tab **Ván**, còn ván bài và người chơi dùng chung một tab. Đăng nhập CLB một lần trong tab Ván hoặc Cài đặt. Sau đó ứng dụng tự đọc mỗi khi mở.

Tab **Ván** hiện những gì đang diễn ra ở CLB, kể cả khi chưa đăng nhập.

- **Đang diễn ra**: cấp, bàn, mức cược, số người còn lại, số nhóm và thời gian đã đấu; góc trên bên phải ghi dữ liệu cập nhật bao lâu trước. Mở ra để xem đếm ngược, giờ đóng mua vào, stack trung bình, quỹ thưởng, cách chia thưởng và các mức cược.
- **Danh sách ván này**: khi bàn đã mở, các tên nằm dưới bàn tròn. Kéo nhãn như 小○ vào ghế, rồi chạm ghế đó: người chơi có tên bắt đầu giống vậy hiện trước, người gặp nhiều ở trên. Khi chia bàn, chỉ kéo người ở bàn của bạn. CLB chỉ hiện phần đầu của tên, bạn tự nhận ra đó là ai. Nhãn chỉ lưu trên máy này. Sổ chỉ thay đổi khi bạn chọn người chơi.
- **Sắp tới**: giờ bắt đầu, phí, số chỗ đã đặt và danh sách chờ. Khi đã đăng nhập, nút bên phải dùng để đặt chỗ, vào danh sách chờ hoặc hủy. Chỉ gửi sau khi bấm lần thứ hai. Bấm chỗ khác để xem chi tiết. Danh sách đặt chỗ nằm dưới mỗi ván. Chỉ hiển thị, không lưu vào sổ hay bản sao lưu.
- **Ván của bạn**: có dấu sao, kèm số nhóm và chỗ ngồi. Sau đó hiện thứ hạng, số đã chi và kết quả, có thể mở ván trong sổ, cùng tổng kết theo tháng, năm hoặc tất cả.
- Thông báo CLB, liên kết nhóm và tin nhắn gửi cho bạn cũng ở trang này. Khi thông báo thay đổi, toàn văn hiện lên một lần. Khi đang mở, ứng dụng kiểm tra thường xuyên hơn quanh giờ đã đặt và gần lúc kết thúc. Nếu trang CLB thay đổi, phần không đọc được sẽ bị bỏ qua và báo lại, không ảnh hưởng đến sổ.

Tự ghi sau khi đăng nhập:

- Khi đăng ký, bàn được tự mở. Nếu đăng ký sớm, giờ bắt đầu sẽ chuyển sang lúc CLB bắt đầu, trừ khi bạn đã tự sửa. Lần mua lại được tự thêm, tiền nhận và số chip được ghi khi CLB kết toán. Ván còn thiếu sẽ được thêm, kèm thứ hạng nếu có.
- Ván bạn đã tự ghi chỉ được so sánh. Nếu số liệu khác, bạn chọn số nào được giữ. Không tự sửa hay xóa, và ván bạn đã xóa sẽ không quay lại.
- Khi đóng ứng dụng, điện thoại đọc khoảng 15 phút một lần, chậm hơn khi tiết kiệm pin. Giờ kết thúc là lúc CLB kết toán, hãy sửa nếu bạn về sớm.
- Việc đăng nhập và đọc diễn ra trên điện thoại. Sổ không được tải lên, số hội viên và tên không được lưu. Điện thoại chỉ giữ một dấu đã xáo trộn để nhận ra khi đổi tài khoản. Khi đó việc tự ghi tạm dừng và hỏi bạn. Bấm **Tắt** trong Cài đặt để đăng xuất và ngừng đọc.
- Nếu không cần tab Ván, hãy tắt ở mục CLB trong Cài đặt. Ván bài và người chơi sẽ tách riêng như cũ, việc tự ghi vẫn tiếp tục.

iPhone và bản web không đọc được trang CLB nên giữ nguyên giao diện. Bản sao lưu vẫn nhập qua lại được.

### Tính bài và All-in EV

| Tính năng | Hold’em tính giờ | Omaha | Giải đấu |
| --- | --- | --- | --- |
| Chốt và mua thêm | Có | Có | Có |
| Ước tính từ chip | Có | Có | Nhập thưởng |
| All-in EV | Có | PLO4, PLO5 | — |
| Ghi bài, trò chuyện và xem lại | Có | — | Ván Hold’em |

**Tính bài** luôn mở ở NLH. Chọn PLO4 hoặc PLO5 nếu cần. Lá trống được chia ngẫu nhiên. Chỉ NLH hỗ trợ khoảng bài. NLH và PLO4 hỗ trợ tối đa 10 người, PLO5 tối đa 9. Omaha bắt buộc dùng đúng hai lá tẩy và ba lá chung. Mỗi chế độ giữ bài đã chọn cho tới khi đóng máy tính.

Trong hồ sơ người chơi, đặt tên, nhãn và cỡ cược cho khoảng bài tẩy. Kéo thanh trượt để chọn từ mạnh đến yếu hoặc loại từ yếu đến mạnh. Tỷ lệ tính trên 1.326 tổ hợp. Chạm hoặc kéo để sửa, đếm số lần thấy bài và hoàn tác. Bài đã thấy vẫn được giữ.

Hàng **Tỷ lệ** phía trên bảng bài quyết định điền bao nhiêu phần của mỗi tay bài: 20%, 50%, 80%, 100% hoặc tự nhập từ 0 đến 100, sau đó chạm hoặc kéo. Ô điền một phần hiện mức cao thấp và phần trăm. Phần Tính bài cũng có hàng này và tính equity theo tỷ lệ của từng tay bài. Thanh trượt không đổi những bài đã điền, chỉ thêm bài mới theo tỷ lệ đang chọn.

Chọn **Ghi all-in** khi chốt hoặc mở buổi đã lưu. Nhập phần góp từng người và chip chết. Khi tự chia pot, ứng dụng trả lại phần không ai theo, đưa chip chết vào pot chính và tính riêng từng pot. Nếu còn chip phía sau, có thể tự chia pot.

- **Tổng quan** hiển thị buổi hoặc ngày gần nhất trong bộ lọc. Khoảng thời gian chọn lần trước, như Tất cả hay Tháng này, vẫn giữ khi mở lại ứng dụng. Phân tích nhớ riêng. Chạm hoặc kéo biểu đồ rồi mở thẻ bên dưới. Quay lại vẫn giữ điểm và bộ lọc. EV/giờ bằng lãi EV chia tổng giờ chơi.
- **Chi tiết** có tổng theo ngày và thêm tổng EV nếu có all-in. **EV − thực** là phần chênh lệch của ván. Cộng tất cả chênh lệch vào lãi thực để được lãi EV của buổi. Mở chi tiết pot để xem hai số tiền. **EV Diff** ở tổng quan tính theo chiều ngược lại, thực tế trừ EV. Tiền thực nhận vẫn giữ nguyên.
- **Phân tích** so sánh theo mức, tự đánh giá, mua thêm, giờ bắt đầu, thứ, tháng, năm và người cùng bàn. Thu chi riêng không tính vào kết quả của từng mức.

## Ghi và xem lại ván

Trong **Ván bài → Ván all-in**, chạm một ván để xem bài và tỷ lệ thắng, rồi chạm vào buổi chơi liên kết để mở chi tiết. Danh sách dùng dữ liệu đã ghi nên không tính lãi lỗ hai lần.

Chạm bảng nhỏ để xem số lần all-in theo 169 nhóm bài tẩy Hold’em. Chọn một ô hoặc nhóm bài phổ biến để lọc cả biểu đồ và danh sách. Đường liền là lãi ròng thực tế, đường đứt là EV. Một mức dùng chip. Nhiều mức được quy đổi gần đúng sang NT$ theo vốn và số chip ban đầu của từng buổi. Omaha và ván thiếu bài tẩy vẫn được tính trong tổng quan và danh sách.

Chạm ghế của đối thủ đã hành động rồi chọn **Đổi người chơi** hoặc **Chọn người chơi**. Bạn cũng có thể nhấn giữ ghế. Bài tẩy, stack và hành động của ghế vẫn được giữ nguyên.

**Ghi trên bàn** cho phép chọn vị trí, bài, stack và hành động. Bỏ qua ghế chưa tham gia trước flop sẽ ghi fold. Sau flop, ứng dụng ghi check nếu hợp lệ. Hãy kiểm tra thứ tự và số chip trước khi lưu.

**Trò chuyện** cho phép gõ hoặc dùng nhập giọng nói của bàn phím. Bạn có thể kể theo bất kỳ thứ tự nào. Cho biết số người, mức, vị trí, stack, bài và cỡ cược bằng chip, BB hoặc tỷ lệ pot. Nếu chỉ nhớ `JJ`, `AQo` hoặc `KJs`, ứng dụng chọn chất minh họa không trùng và đánh dấu ước tính. Bạn cũng có thể nhập mã này vào ô bài tẩy khi kiểm tra.

Khi ghi tắt trên máy, bắt đầu mỗi hành động bằng vị trí. Đặt biệt danh trong ngoặc. Tố ghi tổng mức cược của vòng, theo chỉ tính phần còn thiếu.

> 8 người 200/400 tôi LJ AsKh open 2.5BB, HJ 3B 9BB, LJ C. Flop Qh7s2c, LJ X, HJ B 6BB, LJ F. Ghi chú: Cược flop hơi lớn.

Kiểm tra diễn biến, trả lời các câu hỏi còn thiếu hoặc chọn **Ước giúp tôi**. Dùng `~2.5BB` cho số ước tính. Bàn dừng ở đầu ván để bạn xem từng bước. Chỉ khi nhấn **Lưu ván** thì ván mới vào lịch sử. Kiểm tra chất và chip trước khi chuyển sang All-in EV.

Sơ đồ hiển thị bài chung, pot và cược từng vòng. Có thể đổi giữa chip và BB, chép ghi tắt, sửa liên kết buổi chơi hoặc lưu PNG. Ảnh ẩn tên và ghi chú riêng nhưng có bài và stack. Nút chuyển hành động bỏ qua fold trước flop và giữ fold sau flop. Dùng nút từng bước để xem mọi hành động.

**Chỗ còn thiếu có màu đỏ.** Ô cần điền có viền và chấm đỏ. Dòng trên cùng cho biết còn thiếu mấy chỗ và đưa bạn tới ô tiếp theo. Dấu `?` đỏ trong diễn biến cũng chạm được. Nếu all-in ở river chưa có số chip, chỉ cần bạn đã nói stack ban đầu hoặc stack hiệu dụng. Ứng dụng trừ phần đã cược và đánh dấu là ước tính.

### Ghi tự do

**Ván bài → Ghi tự do** lưu một ván hoặc suy nghĩ bằng chữ thường, không cần xem lại được từng bước. Có thể liên kết nhiều người chơi và một buổi. Biệt danh đã có sẽ được liên kết tự động và có thể bỏ. Ghi chú xuất hiện trong lịch sử ván, hồ sơ người chơi và chi tiết buổi. Phần viết dở được giữ làm bản nháp.

Khi muốn xem lại từng bước, mở ghi chú và chọn **Chuyển thành ván xem lại được**. Với ván chưa đủ dữ kiện, chọn **Lưu thành ghi tự do** để giữ nguyên văn. Ghi tự do chỉ nằm trên máy và trong bản sao lưu, không ảnh hưởng lãi lỗ hay EV.

### Trò chuyện trực tuyến và quyền riêng tư

Dịch vụ hiện dùng Gemini Helium. Khi nhấn **Gửi**, nội dung ván này, thông tin bàn, biệt danh được nhắc và phần sửa sẽ đến dịch vụ và nhà cung cấp mô hình. Việc đối chiếu hồ sơ diễn ra trên máy. Ghi trên bàn, ghi tắt cục bộ, ghi all-in và chốt buổi không gọi mô hình.

Khi hiện **Đã nhận**, bạn có thể chuyển ứng dụng. Mở lại **Ván bài** để nhận kết quả. Kết quả chờ lấy nằm trong bộ nhớ máy chủ 15 phút và mất nếu dịch vụ khởi động lại. Máy lưu tạm nội dung đang chờ bên ngoài sổ cho tới khi xem, bỏ hoặc mở lại sau 24 giờ. Nếu hết hạn, gửi lại nội dung đã lưu. Giữ kín mã tác vụ.

Trong giai đoạn thử nghiệm, máy chủ giữ nội dung đã gửi, câu hỏi, phần bổ sung, câu trả lời và kết quả để cải thiện việc ghi bài. Chỉ quản trị viên máy chủ có thể xem hoặc xóa bản ghi này. Xóa dữ liệu điện thoại không xóa bản ghi trên máy chủ. Hãy dùng biệt danh và tránh thông tin cá nhân. Nội dung chưa gửi và chỉnh sửa ván sau đó vẫn nằm trên thiết bị.

## Sao lưu, cập nhật và đổi máy

**Xuất bản sao lưu JSON đầy đủ trước khi cập nhật.** Buổi chơi, hồ sơ và ghi chú lưu trên máy. GitHub Pages cung cấp ứng dụng và bản cập nhật, không nhận sổ của bạn. Thống kê sử dụng mặc định tắt và được xuất riêng.

1. Trong **Sổ và sao lưu**, chọn **Xuất bản sao lưu**. Trên iPhone chọn **Lưu vào Tệp**, nên lưu thêm vào iCloud Drive. Nếu tải trực tiếp, kiểm tra mục Tải về.
2. Trên Android, cài APK mới đè lên bản cũ. Trên iPhone, mở từ biểu tượng cũ khi có mạng rồi chọn **Kiểm tra cập nhật**. Lưu việc đang làm, đóng mọi cửa sổ ứng dụng rồi mở lại từ biểu tượng cũ. Kiểm tra phiên bản trong cài đặt.
3. Chọn tệp JSON trong **Nhập dữ liệu**. **Gộp dữ liệu** giữ bản trên máy nếu trùng mã. Người chơi trùng tên vẫn được lưu riêng trừ khi bạn xác nhận là cùng người. Tệp lịch sử chỉ cho phép gộp. Với bản sao lưu đầy đủ, bạn còn có thể chọn **Thay toàn bộ sổ bằng bản sao…**. Hãy sao lưu sổ hiện tại, đối chiếu số lượng rồi mới nhấn **Thay sổ**.

Địa điểm và mức tự tạo dùng định dạng sao lưu v3 từ phiên bản 0.9.38. Vẫn nhập được v1 và v2. Buổi nhập vào giữ quy tắc lúc mở bàn.

**Điểm khôi phục tự động (từ 1.0.7).** Ứng dụng tự giữ một bản sổ ở vùng riêng trên máy sau khi cập nhật, khi mở lần đầu trong ngày, sau khi có thay đổi và trước khi nhập dữ liệu. Giữ từng ngày trong một tuần, sau đó theo tuần và tháng, tối đa khoảng 24 bản. Vào **Sổ và sao lưu**, mở **Điểm khôi phục** rồi chọn **Khôi phục** để gộp hoặc thay toàn bộ sổ. Nếu không lưu được điểm khôi phục, sổ vẫn được lưu bình thường và phần cài đặt sẽ nhắc bạn xuất bản sao.

Điểm khôi phục nằm trên cùng thiết bị. Gỡ ứng dụng hoặc xóa dữ liệu web sẽ xóa các bản này.

**Sao lưu tự động trên Android (từ 1.0.8).** Từ Android 10, sổ cũng được tự lưu vào thư mục `Download/Live Poker Ledger`. Không cần chọn thư mục hay cấp quyền. Mục hoặc ván mới được lưu ngay. Các chỉnh sửa khác chờ tối đa ba giờ, hoặc đến lần mở đầu tiên của ngày hôm sau. Mỗi lần là một tệp mới. Ứng dụng không thay hay xóa bản cũ, và bản sao lưu không tự thay sổ của bạn. Nếu có quá nhiều tệp, bạn có thể tự xóa. Tên tệp bắt đầu bằng ngày giờ. Tệp vẫn còn sau khi gỡ ứng dụng. Để khôi phục, cài lại, chọn **Nhập dữ liệu** rồi chọn một tệp. Tệp không được mã hóa, ai mở được thư mục này đều đọc được. Hãy lưu ý khi cho mượn máy hoặc đồng bộ thư mục tải xuống. Trang chính chỉ nhắc khi sao lưu tự động không thành công. Nếu mất máy, các tệp này cũng mất theo, nên thỉnh thoảng hãy lưu thêm một bản vào máy tính hoặc đám mây.

**iPhone.** Ứng dụng web không thể tự ghi vào iCloud, nên trang chính nhắc bạn lưu một bản vào iCloud Drive, nhiều nhất mỗi tháng một lần. Lời nhắc chỉ hiện trong một ngày và không xuất hiện ngay sau khi cập nhật.

Ứng dụng giữ bản trước cập nhật và bản trước khôi phục riêng trên máy nếu đủ dung lượng. Tải các bản này trong cài đặt. Lần cập nhật hoặc khôi phục tiếp theo có thể thay bản trước. Nếu không thấy sổ, kiểm tra đúng trình duyệt, thiết bị và biểu tượng. Đừng xóa dữ liệu web, gỡ ứng dụng hoặc ghi đè lên bản tốt. Lưu riêng tệp gốc bị lỗi. Tệp rỗng không khôi phục được dữ liệu đã mất.

## Dành cho nhà phát triển và trợ lý chuyển dữ liệu

[Định dạng sổ](format/ledger.md) · [Định dạng ván bài](format/README.md) · [JSON Schema](format/hand-history.schema.json) · [Ví dụ giả lập](format/example.json) · [Công cụ kiểm tra](format/check-hands.cjs)

<details>
<summary>Tự triển khai dịch vụ ghi bài bằng chữ</summary>

Chạy [hand_service.py](server/hand_service.py) bằng Python 3 cùng thư mục với [hand_terms.md](server/hand_terms.md) và [hand_names.txt](server/hand_names.txt). Địa chỉ mặc định là `127.0.0.1:8765/hand`. Dùng HTTPS cho web và Android. Đặt `HAND_PROVIDER` thành `gemini` hoặc `deepseek` và cấu hình `GEMINI_API_KEY` hoặc `DEEPSEEK_API_KEY` trên máy chủ. Cũng có thể chọn `ollama` và `HAND_OLLAMA_PORT` (mặc định 11434). Chọn `HAND_MODEL` và tên hiển thị `LPL_HAND_MODEL`. Không đưa khóa vào ứng dụng.

Với `helium`, chỉ [tiến trình riêng](server/hand_helium.py) nhận thông tin đăng nhập mô hình. API liên lạc qua Unix socket. Giữ tối đa hai cuộc trò chuyện nhàn rỗi trong mười phút. Khi hết hạn, dịch vụ dùng tin nhắn và bản nháp trước để tiếp tục. Có thể bật `HAND_CACHE_STATS=1` để xem số liệu [bộ nhớ đệm Gemini](https://ai.google.dev/gemini-api/docs/caching).

Gửi POST với `task` ngẫu nhiên gồm 32 ký tự hex viết thường và nội dung ván. Sau HTTP 202, chỉ dùng mã tác vụ để lấy kết quả. Khi bổ sung, gửi mã mới và `previousTask`. Kiểm tra trạng thái không tính vào giới hạn. Mặc định tối đa 60 lần gọi mô hình mỗi giờ cho một tiến trình và 45 lần mỗi nguồn qua Tailscale Funnel cục bộ. Chỉnh bằng `HAND_LIMIT_PER_HOUR` và `HAND_LIMIT_PER_SOURCE`. Giới hạn này không xác thực người dùng.

Nếu cần lưu lịch sử, chạy [hand_archive.py](server/hand_archive.py) với `serve` bằng tài khoản Linux riêng, vùng lưu riêng và systemd socket giới hạn quyền. Đặt `HAND_ARCHIVE_SOCKET` trỏ đến socket đó. Không cấp quyền đọc cơ sở dữ liệu cho API. Không cấu hình socket thì không ghi kho lưu trữ này.

</details>

Triển khai `docs/` qua HTTPS, giữ đường dẫn tương đối và `sw.js`. Bản Web ZIP chứa trang tĩnh. Với Android, đóng gói tệp web vào gốc `assets/` của dự án WebView trong `android/`. Khóa ký không được phân phối cùng mã nguồn.

## Giấy phép

Mã nguồn, tài liệu và dữ liệu mẫu dùng [giấy phép MIT](LICENSE).
