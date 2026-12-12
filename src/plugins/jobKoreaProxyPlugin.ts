import type { Plugin } from 'vite'
import axios from 'axios'

function extractJobListFromHtml(html: string) {
  const regex = /self\.__next_f\.push\(\[1,"([\s\S]*?)"\]\)/g
  let match: RegExpExecArray | null
  while ((match = regex.exec(html)) !== null) {
    const raw = '"' + match[1] + '"'
    let decoded = ''
    try {
      decoded = JSON.parse(raw)
    } catch {
      continue
    }
    if (decoded.includes('totalElements') && decoded.includes('JOB_LIST')) {
      const pos = decoded.indexOf('{"state":{"mutations"')
      if (pos !== -1) {
        let openBraces = 0
        let endPos = -1
        for (let i = pos; i < decoded.length; i++) {
          if (decoded[i] === '{') openBraces++
          else if (decoded[i] === '}') {
            openBraces--
            if (openBraces === 0) {
              endPos = i + 1
              break
            }
          }
        }
        if (endPos !== -1) {
          try {
            const jsonStr = decoded.slice(pos, endPos)
            const parsed = JSON.parse(jsonStr)
            const queries = parsed?.state?.queries || []
            for (const q of queries) {
              if (q?.state?.data?.content && typeof q?.state?.data?.totalElements === 'number') {
                return {
                  totalElements: q.state.data.totalElements,
                  totalPages: q.state.data.totalPages,
                  pageSize: q.state.data.pageSize,
                  pageNumber: q.state.data.pageNumber,
                  content: q.state.data.content,
                }
              }
            }
          } catch (e) {
            console.error('Failed to parse inner JSON:', e)
          }
        }
      }
    }
  }
  return null
}

export function jobKoreaProxyPlugin(): Plugin {
  return {
    name: 'jobkorea-proxy-plugin',
    configureServer(server) {
      server.middlewares.use('/api/jobkorea', async (req, res) => {
        try {
          const url = new URL(req.url || '', `http://${req.headers.host}`)
          const keyword = url.searchParams.get('keyword') || 'SI Java React'
          const page = url.searchParams.get('page') || '1'
          const ord = url.searchParams.get('ord') || 'RegDtDesc' // 최신등록순

          const targetUrl = `https://www.jobkorea.co.kr/Search/?stext=${encodeURIComponent(
            keyword,
          )}&tabType=recruit&Ord=${ord}&Page_No=${page}`

          const response = await axios.get(targetUrl, {
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
              Accept:
                'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
              'Accept-Language': 'ko-KR,ko;q=0.9,en-US;q=0.8,en;q=0.7',
            },
            timeout: 10000,
          })

          const parsedData = extractJobListFromHtml(response.data)

          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          if (parsedData) {
            res.end(JSON.stringify({ success: true, ...parsedData }))
          } else {
            res.end(
              JSON.stringify({
                success: false,
                message: 'No job data found or layout changed',
                content: [],
              }),
            )
          }
        } catch (err: any) {
          console.error('[jobkorea-proxy] Error:', err.message)
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.statusCode = 500
          res.end(JSON.stringify({ success: false, error: err.message, content: [] }))
        }
      })
    },
  }
}
