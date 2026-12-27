// Retired: Marieb.io now sends guided inquiries directly through Formspree.
// No paid API calls or credentials are needed by this endpoint.
export default function handler(req,res){
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  return res.status(410).json({error:'The AI liaison has been retired. Visit https://marieb.io/#engage to contact Dan.'});
}
