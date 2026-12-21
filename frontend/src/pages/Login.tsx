import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { pb } from '@/lib/pocketbase'
import { SESSION_LAST_ACTIVITY_KEY } from '@/lib/constant'
import { logger } from '@/lib/logger'
import { motion } from 'framer-motion'
import Logo from '@/assets/rh-studio-transparent.png'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardFooter } from '@/components/ui/card'
import { AlertCircle, Eye, EyeOff, Loader2 } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { toast } from 'sonner'

export default function Login() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    try {
      await pb.collection('users').authWithPassword(email, password)
      if (pb.authStore.isValid) {
        // Sesi baru = aktivitas baru. Reset timestamp agar pengecekan
        // "session expired" tidak memakai sisa sesi sebelumnya.
        localStorage.setItem(SESSION_LAST_ACTIVITY_KEY, String(Date.now()))
        toast.success('Login successful! Welcome.')
        navigate('/')
      }
    } catch (err: any) {
      logger.error(err?.message ?? err)
      const msg = 'Incorrect email or password.'
      setError(msg)
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  return (
    // Container background abu-abu
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
      {/* CARD UTAMA: Tidak boleh ada initial={{opacity: 0}} di sini agar logo tujuan ready */}
      <Card className="w-full max-w-sm shadow-xl border-t-4 border-t-primary relative z-10 bg-white">
        {/* HEADER: Tempat Logo Mendarat */}
        <CardHeader className="space-y-4 flex flex-col items-center pb-2 pt-8">
          <motion.img
            layoutId="rh-logo"
            src={Logo}
            alt="RH Studio Logo"
            className="h-52 w-auto object-contain mb-2"
            // TAMBAHAN PENTING: Paksa opacity 1 sejak awal
            initial={{ opacity: 1 }}
            transition={{
              type: 'spring',
              stiffness: 130,
              damping: 20,
              mass: 1,
            }}
          />
        </CardHeader>

        {/* KONTEN FORM: Ini yang kita animasikan muncul setelah logo mendarat */}
        <CardContent>
          <motion.div
            // Animasi container form: Muncul dari bawah dengan stagger
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              delay: 0.3, // Tunggu logo mendarat dulu sebentar
              duration: 0.5,
              ease: 'easeOut',
              when: 'beforeChildren', // Animasikan container dulu
              staggerChildren: 0.1, // Lalu anak-anaknya berurutan
            }}
            className="space-y-4"
          >
            {/* Alert Error */}
            {error && (
              <motion.div
                variants={{
                  hidden: { opacity: 0, y: -10 },
                  visible: { opacity: 1, y: 0 },
                }}
              >
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              </motion.div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              {/* Input Email */}
              <motion.div
                variants={{
                  hidden: { opacity: 0, y: 10 },
                  visible: { opacity: 1, y: 0 },
                }}
              >
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="admin@rhstudio.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className="bg-slate-50"
                  />
                </div>
              </motion.div>

              {/* Input Password */}
              <motion.div
                variants={{
                  hidden: { opacity: 0, y: 10 },
                  visible: { opacity: 1, y: 0 },
                }}
              >
                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <div className="relative">
                    <Input
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="•••••••"
                      required
                      className="bg-slate-50 pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground hover:text-foreground transition-colors"
                      tabIndex={-1}
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              </motion.div>

              {/* Button Login */}
              <motion.div
                variants={{
                  hidden: { opacity: 0, y: 10 },
                  visible: { opacity: 1, y: 0 },
                }}
                className="pt-2"
              >
                <Button
                  type="submit"
                  className="w-full font-semibold"
                  disabled={loading}
                  size="lg"
                >
                  {loading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />{' '}
                      Verifying...
                    </>
                  ) : (
                    'Sign In'
                  )}
                </Button>
              </motion.div>
            </form>
          </motion.div>
        </CardContent>

        {/* Footer Link */}
        <CardFooter className="flex justify-center pb-6">
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.8 }}
            className="text-xs text-muted-foreground text-center"
          >
            Forgot your password? Contact your Super Admin.
          </motion.p>
        </CardFooter>
      </Card>
    </div>
  )
}
