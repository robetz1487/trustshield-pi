/*
 * Seed data for the Directory and Bounties tabs.
 * IMPORTANT: every entry below is DEMO SEED DATA, labelled as such in the UI.
 * TrustShield has not audited these (fictional) entries; they exist so judges
 * and testers can see how statuses, scores and filters work. Real entries are
 * added only after an actual review or community report process.
 */
(function (global) {
  'use strict';

  var directory = [
    { id: 'd1', name: 'Demo Coffee Merchant (seed)', type: 'merchant', status: 'verified', score: 92,
      url: 'example.com/demo-coffee', reports: 0,
      note: { en: 'Demo seed entry showing a verified merchant.', id: 'Entri seed demo: merchant terverifikasi.' } },
    { id: 'd2', name: 'Demo Community Chat (seed)', type: 'community', status: 'community', score: 74,
      url: 'example.com/demo-community', reports: 2,
      note: { en: 'Demo seed entry with a few community reports, none confirmed.', id: 'Entri seed demo dengan beberapa laporan komunitas, belum terkonfirmasi.' } },
    { id: 'd3', name: 'minepi-verify.example (seed)', type: 'app', status: 'high', score: 8,
      url: 'minepi-verify.example', reports: 37,
      note: { en: 'Demo seed entry: lookalike domain asking for passphrases.', id: 'Entri seed demo: domain mirip resmi yang meminta passphrase.' } },
    { id: 'd4', name: 'Demo Grocery Store (seed)', type: 'merchant', status: 'notchecked', score: null,
      url: 'example.com/demo-grocery', reports: 0,
      note: { en: 'Demo seed entry that has not been checked yet.', id: 'Entri seed demo yang belum diperiksa.' } },
    { id: 'd5', name: 'Demo Pi Game (seed)', type: 'app', status: 'verified', score: 88,
      url: 'example.com/demo-game', reports: 1,
      note: { en: 'Demo seed entry showing a verified app.', id: 'Entri seed demo: aplikasi terverifikasi.' } },
    { id: 'd6', name: 'pi-double-reward.example (seed)', type: 'app', status: 'high', score: 5,
      url: 'pi-double-reward.example', reports: 58,
      note: { en: 'Demo seed entry: "double your Pi" giveaway scam pattern.', id: 'Entri seed demo: pola scam giveaway "gandakan Pi".' } },
    { id: 'd7', name: 'Demo Local Seller Group (seed)', type: 'community', status: 'community', score: 66,
      url: 'example.com/demo-sellers', reports: 5,
      note: { en: 'Demo seed entry: mixed community feedback.', id: 'Entri seed demo: umpan balik komunitas beragam.' } },
    { id: 'd8', name: 'Demo Book Shop (seed)', type: 'merchant', status: 'notchecked', score: null,
      url: 'example.com/demo-books', reports: 0,
      note: { en: 'Demo seed entry that has not been checked yet.', id: 'Entri seed demo yang belum diperiksa.' } }
  ];

  var bounties = [
    { id: 'b1', title: { en: 'Report a fake "unlock your Pi" website', id: 'Laporkan situs palsu "unlock Pi"' },
      rewardPi: 5, status: 'open', sponsor: 'TrustShield community pool (demo)',
      desc: { en: 'Demo seed bounty. Submit a working lookalike-domain scam link with evidence. Rewards are paid in Pi after review once A2U payouts are enabled.',
              id: 'Bounty seed demo. Kirim tautan scam domain mirip resmi beserta bukti. Hadiah dibayar dalam Pi setelah peninjauan, setelah pembayaran A2U aktif.' } },
    { id: 'b2', title: { en: 'Report an account impersonating Pi support', id: 'Laporkan akun yang menyamar sebagai support Pi' },
      rewardPi: 3, status: 'open', sponsor: 'TrustShield community pool (demo)',
      desc: { en: 'Demo seed bounty. Provide the username and a screenshot description of the impersonation.',
              id: 'Bounty seed demo. Sertakan username dan deskripsi bukti penyamaran.' } },
    { id: 'b3', title: { en: 'Find a security bug in TrustShield itself', id: 'Temukan bug keamanan di TrustShield sendiri' },
      rewardPi: 10, status: 'open', sponsor: 'TrustShield (demo)',
      desc: { en: 'Demo seed bounty. Responsible disclosure: report privately through the Report tab, category "Security bug".',
              id: 'Bounty seed demo. Laporkan secara bertanggung jawab lewat tab Report, kategori "Bug keamanan".' } }
  ];

  var quiz = [
    { q: { en: 'A message says: "Send your 24-word passphrase to unlock your Pi." What do you do?',
           id: 'Ada pesan: "Kirim passphrase 24 kata untuk membuka Pi kamu." Apa yang kamu lakukan?' },
      options: [
        { en: 'Send it quickly before it expires', id: 'Kirim cepat sebelum kedaluwarsa' },
        { en: 'Never send it — it is a scam', id: 'Jangan pernah kirim — itu scam' },
        { en: 'Send only half of the words', id: 'Kirim separuh katanya saja' }
      ], answer: 1,
      why: { en: 'No legitimate service ever needs your passphrase. Whoever has it owns your wallet.',
             id: 'Layanan resmi tidak pernah butuh passphrase kamu. Siapa pun yang memilikinya menguasai dompetmu.' } },
    { q: { en: 'Which address is the real Pi website?',
           id: 'Alamat mana yang merupakan situs Pi asli?' },
      options: [
        { en: 'minepi-verify.com', id: 'minepi-verify.com' },
        { en: 'minepi.com', id: 'minepi.com' },
        { en: 'minepi.com.login-example.net', id: 'minepi.com.login-example.net' }
      ], answer: 1,
      why: { en: 'Only minepi.com (and its subdomains) and pinet.com are official. Lookalikes are scams.',
             id: 'Hanya minepi.com (dan subdomainnya) serta pinet.com yang resmi. Yang mirip-mirip adalah scam.' } },
    { q: { en: 'Someone promises "1 Pi = $314,159, guaranteed" if you pay a small fee first. This is…',
           id: 'Seseorang menjanjikan "1 Pi = $314.159, dijamin" jika kamu bayar biaya kecil dulu. Ini…' },
      options: [
        { en: 'A great opportunity', id: 'Peluang bagus' },
        { en: 'A classic scam pattern', id: 'Pola scam klasik' },
        { en: 'Official Pi pricing', id: 'Harga resmi Pi' }
      ], answer: 1,
      why: { en: 'Unrealistic guaranteed prices plus a pay-first fee is a textbook scam.',
             id: 'Harga fantastis yang "dijamin" plus bayar dulu adalah scam klasik.' } },
    { q: { en: 'An account named "Pi_Support_Official" DMs you asking for your OTP code. You should…',
           id: 'Akun bernama "Pi_Support_Official" DM kamu meminta kode OTP. Kamu sebaiknya…' },
      options: [
        { en: 'Share the code, they are support', id: 'Berikan kodenya, mereka support' },
        { en: 'Refuse and report the account', id: 'Tolak dan laporkan akunnya' },
        { en: 'Ask them to prove it by sending Pi first', id: 'Minta bukti kirim Pi dulu' }
      ], answer: 1,
      why: { en: 'Real support never asks for OTP codes. Usernames are easy to fake.',
             id: 'Support asli tidak pernah meminta kode OTP. Username mudah dipalsukan.' } },
    { q: { en: 'Before trusting a new Pi app or merchant, the safest first step is…',
           id: 'Sebelum percaya aplikasi/merchant Pi baru, langkah pertama paling aman adalah…' },
      options: [
        { en: 'Check it in TrustShield and read community reports', id: 'Periksa di TrustShield dan baca laporan komunitas' },
        { en: 'Send a large amount to test', id: 'Kirim jumlah besar untuk tes' },
        { en: 'Trust it if the logo looks official', id: 'Percaya saja kalau logonya terlihat resmi' }
      ], answer: 0,
      why: { en: 'Check before you trust: look at the risk score and reports first, start small.',
             id: 'Periksa sebelum percaya: lihat skor risiko dan laporan dulu, mulai dari kecil.' } }
  ];

  var examples = [
    { label: { en: 'Fake unlock message', id: 'Pesan unlock palsu' },
      text: 'URGENT! Your Pi is locked. Send your 24-word passphrase to unlock your wallet now. 1 Pi = $314,159 guaranteed! Visit minepi-verify.com' },
    { label: { en: 'Giveaway scam', id: 'Scam giveaway' },
      text: 'Pi Network giveaway! Double your Pi: send 10 Pi first and receive 20 Pi back. Claim your reward at pi-double-reward.example — limited time!' },
    { label: { en: 'Official site', id: 'Situs resmi' },
      text: 'https://minepi.com' },
    { label: { en: 'Normal message', id: 'Pesan normal' },
      text: 'Hi, thanks for buying coffee at my shop. You can pay 2 Pi at the counter when you pick it up tomorrow.' }
  ];

  global.TrustShieldData = { directory: directory, bounties: bounties, quiz: quiz, examples: examples };
})(window);
