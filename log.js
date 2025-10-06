export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end()

  try {
    const { ts } = req.body
    console.log('Snapshot received at', new Date(ts).toISOString())
    // For demo, we are not storing images. In production, push to DB or cloud storage.
    res.status(200).json({ ok: true })
  } catch (e) {
    console.error(e)
    res.status(500).json({ ok: false })
  }
}
