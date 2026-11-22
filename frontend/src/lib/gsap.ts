/**
 * The one place GSAP is imported and its plugins registered.
 * Import { gsap, ScrollTrigger, SplitText, useGSAP } from '@/lib/gsap' everywhere else.
 */
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { SplitText } from 'gsap/SplitText'
import { useGSAP } from '@gsap/react'

gsap.registerPlugin(useGSAP, ScrollTrigger, SplitText)
gsap.defaults({ ease: 'power3.out', duration: 0.8 })
ScrollTrigger.config({ ignoreMobileResize: true })

// Handy for debugging in the browser console (e.g. __gsap.ScrollTrigger.getAll().length). Not exposed in production builds.
if (import.meta.env.DEV) (window as unknown as { __gsap: unknown }).__gsap = { gsap, ScrollTrigger }

export { gsap, ScrollTrigger, SplitText, useGSAP }
