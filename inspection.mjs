// Only retry a failed navigation. A working HTTP response with a broken task
// is still a failed inspection, even if the preceding request was retried.
export async function inspectWithRetry(attempt) {
  const reason = (status) => status ? 'HTTP ' + status : '连接失败或超时'
  let result = await attempt()
  let retry = ''
  if ([0, 408, 429, 500, 502, 503, 504].includes(result.http)) {
    retry = '首次访问' + reason(result.http) + '，重试后'
    await new Promise((resolve) => setTimeout(resolve, 200))
    result = await attempt()
  }
  const issue = result.http === undefined ? result.issue : '原站无法读取（' + reason(result.http) + '）。'
  return { ...result, issue, retry }
}
