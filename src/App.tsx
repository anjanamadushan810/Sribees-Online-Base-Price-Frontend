import { Spin } from 'antd'
import { lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth/AuthContext'
import LoginPage from './auth/LoginPage'
import AppLayout from './components/AppLayout'

// Each page is its own chunk: the first load carries only the shell and the login.
const Home = lazy(() => import('./pages/Home'))
const BasePrices = lazy(() => import('./pages/BasePrices'))
const Branches = lazy(() => import('./pages/Branches'))
const Held = lazy(() => import('./pages/Held'))
const OrderDetail = lazy(() => import('./pages/OrderDetail'))
const Orders = lazy(() => import('./pages/Orders'))
const SupplierDetail = lazy(() => import('./pages/SupplierDetail'))
const Suppliers = lazy(() => import('./pages/Suppliers'))
const Users = lazy(() => import('./pages/Users'))
const Labels = lazy(() => import('./pages/Labels'))
const QuickBuy = lazy(() => import('./pages/QuickBuy'))
const Reorder = lazy(() => import('./pages/Reorder'))
const ReceiveGoods = lazy(() => import('./pages/ReceiveGoods'))
const HeldStock = lazy(() => import('./pages/HeldStock'))
const Damaged = lazy(() => import('./pages/Damaged'))

export default function App() {
  const { me, ready } = useAuth()
  if (!ready) return <div className="center"><Spin size="large" /></div>
  if (!me) return <LoginPage />
  return (
    <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<Home />} />
          <Route path="/suppliers" element={<Suppliers />} />
          <Route path="/suppliers/:id" element={<SupplierDetail />} />
          <Route path="/orders" element={<Orders />} />
          <Route path="/orders/:id" element={<OrderDetail />} />
          <Route path="/orders/:id/receive" element={<ReceiveGoods />} />
          <Route path="/base-prices" element={<BasePrices />} />
          <Route path="/held" element={<Held />} />
          <Route path="/labels" element={<Labels />} />
          <Route path="/held-stock" element={<HeldStock />} />
          <Route path="/damaged" element={<Damaged />} />
          <Route path="/quick-buy" element={<QuickBuy />} />
          <Route path="/reorder" element={<Reorder />} />
          <Route path="/branches" element={<Branches />} />
          <Route path="/users" element={<Users />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
    </Routes>
  )
}
