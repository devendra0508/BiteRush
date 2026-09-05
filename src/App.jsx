import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import { CartProvider } from './context/CartContext'
import { LocationProvider } from './context/LocationContext'
import ProtectedRoute from './components/layout/ProtectedRoute'

import Login from './pages/auth/Login'
import Signup from './pages/auth/Signup'

import Home from './pages/consumer/Home'
import RestaurantDetail from './pages/consumer/RestaurantDetail'
import Cart from './pages/consumer/Cart'
import Account from './pages/consumer/Account'
import SelectLocation from './pages/consumer/SelectLocation'
import AddAddress from './pages/consumer/AddAddress'
import Rescue from './pages/consumer/Rescue'
import Budget from './pages/consumer/Budget'
import Checkout from './pages/consumer/Checkout'
import OrderTracking from './pages/consumer/OrderTracking'

import { OwnerProvider } from './context/OwnerContext'
import OwnerDashboard from './pages/owner/Dashboard'
import RestaurantSetup from './pages/owner/RestaurantSetup'
import MenuManager from './pages/owner/MenuManager'
import ImportRestaurant from './pages/owner/ImportRestaurant'
import Orders from './pages/owner/Orders'

/**
 * The customer side of the app: locked to customer accounts, and wrapped in
 * LocationProvider so every screen knows which city the user is in.
 */
function CustomerArea() {
  return (
    <ProtectedRoute role="customer">
      <LocationProvider />
    </ProtectedRoute>
  )
}

/**
 * Routes.
 *
 * The app is LOGIN-FIRST: nothing is visible until you sign in. After that,
 * the two sides never mix — a customer account cannot open an owner screen
 * and an owner account cannot open a customer screen.
 */
export default function App() {
  return (
    <AuthProvider>
      <CartProvider>
        <BrowserRouter>
          <Routes>
            {/* ---- Auth: the only screens a logged-out visitor can reach ---- */}
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />

            {/* ---- Customer app ---- */}
            <Route element={<CustomerArea />}>
              <Route path="/" element={<Home />} />
              <Route path="/r/:id" element={<RestaurantDetail />} />
              <Route path="/cart" element={<Cart />} />
              <Route path="/account" element={<Account />} />
              <Route path="/location" element={<SelectLocation />} />
              <Route path="/address/new" element={<AddAddress />} />
              <Route path="/rescue" element={<Rescue />} />
              <Route path="/budget" element={<Budget />} />
              <Route path="/checkout" element={<Checkout />} />
              <Route path="/order/:id" element={<OrderTracking />} />
            </Route>

            {/* ---- Owner (login required) ----
                 OwnerProvider loads the restaurant once and renders whichever
                 owner screen is showing inside it. */}
            <Route
              path="/owner"
              element={
                <ProtectedRoute role="owner">
                  <OwnerProvider />
                </ProtectedRoute>
              }
            >
              <Route index element={<OwnerDashboard />} />
              <Route path="restaurant" element={<RestaurantSetup />} />
              <Route path="menu" element={<MenuManager />} />
              <Route path="import" element={<ImportRestaurant />} />
              <Route path="orders" element={<Orders />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </CartProvider>
    </AuthProvider>
  )
}
