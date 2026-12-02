import { useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { Session } from '@supabase/supabase-js'
import { useQuery } from '@tanstack/react-query'
import { supabase } from './lib/supabase'
import { myProfile } from './lib/queries'
import { UA_MANAGER_ROLES, UA_ROLES } from './lib/types'
import Shell from './components/Shell'
import Login from './routes/Login'
import Dashboard from './routes/Dashboard'
import Lessons from './routes/Lessons'
import Runs from './routes/Runs'
import RunDetail from './routes/RunDetail'
import Apps from './routes/Apps'
import ManageApps from './routes/ManageApps'
import AppDetail, { ManageAppDetail } from './routes/AppDetail'
import Bugs from './routes/Bugs'
import Libraries from './routes/Libraries'
import Tags from './routes/Tags'
import Users from './routes/Users'
import Requests from './routes/Requests'
import Stores from './routes/Stores'
import Ads from './routes/Ads'
import AdsBuilder from './routes/AdsBuilder'
import AdsAppDetail from './routes/AdsAppDetail'
import AdsScenarioDetail from './routes/AdsScenarioDetail'
import Partners from './routes/Partners'
import Competitors from './routes/Competitors'
import CompetitorDetail from './routes/CompetitorDetail'
import Compare from './routes/Compare'
import CompareDetail from './routes/CompareDetail'
import UaReport from './routes/UaReport'
import CronJobs from './routes/CronJobs'
import LtvReport from './routes/LtvReport'

const qc = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: 1 } },
})

/** Chặn trang NỘI BỘ (Runs/Lessons/Bugs/Dashboard/Users…) với non-admin.
 *  RLS đã chặn dữ liệu; đây chỉ để non-admin không rơi vào trang rỗng/permission —
 *  đá về /apps. Đang tải hồ sơ thì chưa render (tránh nháy). */
function RequireAdmin({ children }: { children: React.ReactNode }) {
  const me = useQuery({ queryKey: ['me'], queryFn: myProfile })
  if (me.isLoading) return null
  if (me.data?.role !== 'admin') return <Navigate to="/apps" replace />
  return <>{children}</>
}

/** Chặn theo danh sách role. Evaluations: chỉ UA + Admin được xem (list + detail). */
function RequireRoles({ roles, children }: { roles: string[]; children: React.ReactNode }) {
  const me = useQuery({ queryKey: ['me'], queryFn: myProfile })
  if (me.isLoading) return null
  if (!me.data || !roles.includes(me.data.role)) return <Navigate to="/apps" replace />
  return <>{children}</>
}

/** Redirect cũ → mới, giữ nguyên :package: /competitors/:package → /evaluations/:package.
 *  (Trang Evaluations đổi tên từ Competitors; link/bookmark cũ vẫn chạy.) */
function RedirectCompetitorDetail() {
  const pkg = useParams().package
  return <Navigate to={`/evaluations/${pkg ? encodeURIComponent(pkg) : ''}`} replace />
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setReady(true)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  if (!ready) return null
  // Chưa đăng nhập thì chỉ render màn login. RLS mới là lớp chặn THẬT — chỗ này
  // chỉ để giao diện không hiện một loạt bảng rỗng khó hiểu.
  if (!session) return <Login />

  return (
    <QueryClientProvider client={qc}>
      <BrowserRouter>
        <Routes>
          <Route element={<Shell email={session.user.email ?? ''} />}>
            {/* Công khai cho mọi user còn hiệu lực (RLS lọc dữ liệu) */}
            <Route path="apps" element={<Apps />} />
            <Route path="apps/:id" element={<AppDetail />} />
            <Route path="evaluations" element={<RequireRoles roles={UA_ROLES}><Competitors /></RequireRoles>} />
            <Route path="evaluations/:package" element={<RequireRoles roles={UA_ROLES}><CompetitorDetail /></RequireRoles>} />
            {/* Đường dẫn cũ — redirect sang /evaluations (giữ link/bookmark cũ) */}
            <Route path="competitors" element={<Navigate to="/evaluations" replace />} />
            <Route path="competitors/:package" element={<RedirectCompetitorDetail />} />
            <Route path="compare" element={<RequireRoles roles={UA_ROLES}><Compare /></RequireRoles>} />
            <Route path="compare/:slug" element={<RequireRoles roles={UA_ROLES}><CompareDetail /></RequireRoles>} />
            {/* Quản lý UA — UA Manager + admin XEM (sửa vẫn chỉ admin; RLS + RPC chặn thật) */}
            <Route path="ua-report" element={<RequireRoles roles={UA_MANAGER_ROLES}><UaReport /></RequireRoles>} />
            <Route path="cron-jobs" element={<RequireRoles roles={UA_MANAGER_ROLES}><CronJobs /></RequireRoles>} />
            <Route path="ltv" element={<RequireRoles roles={UA_MANAGER_ROLES}><LtvReport /></RequireRoles>} />
            <Route path="requests" element={<Requests />} />
            {/* Nội bộ — chỉ admin */}
            <Route path="manage-apps" element={<RequireAdmin><ManageApps /></RequireAdmin>} />
            <Route path="manage-apps/:id" element={<RequireAdmin><ManageAppDetail /></RequireAdmin>} />
            <Route index element={<RequireAdmin><Dashboard /></RequireAdmin>} />
            <Route path="lessons" element={<RequireAdmin><Lessons /></RequireAdmin>} />
            <Route path="runs" element={<RequireAdmin><Runs /></RequireAdmin>} />
            <Route path="runs/:id" element={<RequireAdmin><RunDetail /></RequireAdmin>} />
            <Route path="bugs" element={<RequireAdmin><Bugs /></RequireAdmin>} />
            <Route path="libraries" element={<RequireAdmin><Libraries /></RequireAdmin>} />
            <Route path="ads" element={<RequireAdmin><Ads /></RequireAdmin>} />
            <Route path="ads-builder" element={<RequireAdmin><AdsBuilder /></RequireAdmin>} />
            <Route path="ads/apps/:app" element={<RequireAdmin><AdsAppDetail /></RequireAdmin>} />
            <Route
              path="ads/scenarios/:id/:version"
              element={<RequireAdmin><AdsScenarioDetail /></RequireAdmin>}
            />
            <Route path="tags" element={<RequireAdmin><Tags /></RequireAdmin>} />
            <Route path="stores" element={<RequireAdmin><Stores /></RequireAdmin>} />
            <Route path="partners" element={<RequireAdmin><Partners /></RequireAdmin>} />
            <Route path="users" element={<RequireAdmin><Users /></RequireAdmin>} />
            <Route path="*" element={<Navigate to="/apps" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  )
}
