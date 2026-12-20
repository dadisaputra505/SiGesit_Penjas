# Security Spec — SiGesit Penjas Cloud Sync

## 1. Data Invariants
1. Setiap dokumen berada di bawah `/users/{userId}/...` dan hanya dapat dibaca, dibuat, diubah, atau dihapus oleh pemilik sah (`request.auth.uid == userId`) dengan email terverifikasi (`request.auth.token.email_verified == true`).
2. Dokumen `/users/{userId}/workspace/meta` tidak boleh menyimpan blob base64 logo sekolah, kata sandi lokal, atau kunci rahasia API.
3. `ownerId` pada setiap dokumen wajib sama dengan `userId` path dan `request.auth.uid`, serta tidak dapat diubah setelah pembuatan.
4. `sectionId` pada `/users/{userId}/sections/{sectionId}` hanya boleh salah satu dari 18 nama bagian yang diizinkan (`teachers`, `classes`, `students`, `sarpras`, `schedules`, `tps`, `profilDimensions`, `customMaterials`, `customPoints`, `customPointScores`, `groups`, `attendanceSessions`, `gradesKeterampilan`, `gradesKebugaran`, `gradesPengetahuan`, `gradesSikap`, `gradesRemedial`, `aiDocs`), dan field `section` wajib identik dengan `sectionId`.
5. `createdAt` dan `updatedAt` wajib menggunakan `request.time` (server timestamp); `createdAt` bersifat *immutable*.
6. Semua array memiliki batas ukuran tegas (`mapelList <= 40`, `customSikapItems <= 30`, `items <= 2000`) dan elemen pertama (jika tidak kosong) tervalidasi tipenya.
7. Semua query `list` pada `sections` wajib dibatasi `resource.data.ownerId == request.auth.uid`.

## 2. Dirty Dozen Malicious Payloads (All Must Fail with PERMISSION_DENIED)
1. **Cross-user read**: User B membaca `/users/userA/workspace/meta`.
2. **Cross-user write**: User B menulis `/users/userA/sections/students`.
3. **Unverified email spoof**: User dengan `email_verified: false` mencoba menulis `workspace/meta`.
4. **Owner ID spoofing**: User A membuat dokumen dengan `ownerId: "userB"`.
5. **Owner ID mutation**: User A mengubah `ownerId` saat `update`.
6. **Shadow/ghost field injection**: Menambahkan field liar `isAdmin: true` saat `create` atau `update`.
7. **Arbitrary section ID poisoning**: Membuat `/users/userA/sections/evil_collection_999` atau ID sepanjang 200 karakter.
8. **Section mismatch**: Membuat `/users/userA/sections/students` dengan field `section: "teachers"`.
9. **Client timestamp forgery**: Mengirim `createdAt` atau `updatedAt` berupa tanggal masa depan atau string alih-alih `request.time`.
10. **Immutable field mutation**: Mengubah `createdAt` saat `update`.
11. **Oversized/wrong-type array poisoning**: Mengirim `items: "bukan-array"` atau `items: [123]` atau `itemCount` tidak cocok dengan `items.size()`.
12. **School logo / secret injection**: Menambahkan `logo` atau `admin` di `workspace/meta` (ditolak `hasOnly`).
