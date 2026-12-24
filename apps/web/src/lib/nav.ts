import {
  Activity,
  ArchiveRestore,
  BadgeCheck,
  Bell,
  Calendar,
  Copy,
  FileCog,
  FileText,
  HeartPulse,
  History,
  LayoutDashboard,
  type LucideIcon,
  Settings,
  ShieldCheck,
  Workflow,
} from 'lucide-react'
import * as m from '../paraglide/messages'

export interface NavItem {
  to:
    | '/'
    | '/integrity'
    | '/changes'
    | '/files'
    | '/duplicates'
    | '/smart'
    | '/schedules'
    | '/logs'
    | '/notifications'
    | '/automation'
    | '/array'
    | '/backup'
  label: () => string
  icon: LucideIcon
  keywords?: () => string // Also found by these in the command palette
}

/** Pages that share one entry in the sidebar and switch with tabs */
export interface NavSection {
  label: () => string
  icon: LucideIcon
  pages: NavItem[]
}

export const HEALTH_SECTION: NavSection = {
  label: m.nav_health,
  icon: HeartPulse,
  pages: [
    {
      to: '/integrity',
      label: m.nav_integrity,
      icon: BadgeCheck,
      keywords: () => `status scrub ${m.status_modal_scrub_age()}`,
    },
    { to: '/smart', label: m.nav_smart, icon: Activity },
  ],
}

export const SETTINGS_SECTION: NavSection = {
  label: m.nav_settings,
  icon: Settings,
  pages: [
    { to: '/notifications', label: m.nav_notifications, icon: Bell },
    { to: '/automation', label: m.nav_automation, icon: Workflow },
    { to: '/backup', label: m.backup_title, icon: ArchiveRestore },
  ],
}

const SECTIONS = [HEALTH_SECTION, SETTINGS_SECTION]

// The sidebar's first group
export const NAV_ITEMS: Array<NavItem | NavSection> = [
  { to: '/', label: m.nav_dashboard, icon: LayoutDashboard },
  HEALTH_SECTION,
  { to: '/schedules', label: m.schedules, icon: Calendar },
  { to: '/logs', label: m.logs, icon: FileText },
]

// What is on the disks of the selected array, in the sidebar's Files group
export const FILE_NAV_ITEMS: NavItem[] = [
  {
    to: '/changes',
    label: m.nav_changes,
    icon: History,
    keywords: () => `diff fix undelete ${m.nav_recovery()}`,
  },
  {
    to: '/files',
    label: m.nav_files,
    icon: ShieldCheck,
    keywords: () => 'list',
  },
  {
    to: '/duplicates',
    label: m.nav_duplicates,
    icon: Copy,
    keywords: () => 'dup',
  },
]

// The selected array's snapraid.conf, in the sidebar's Array group
export const ARRAY_NAV_ITEM: NavItem = {
  to: '/array',
  label: m.nav_array,
  icon: FileCog,
}

// Every page, for the command palette and the header
export const PAGES: NavItem[] = [
  ...NAV_ITEMS.flatMap((item) => ('pages' in item ? item.pages : item)),
  ...FILE_NAV_ITEMS,
  ARRAY_NAV_ITEM,
  ...SETTINGS_SECTION.pages,
]

export const sectionOf = (pathname: string): NavSection | undefined =>
  SECTIONS.find((section) =>
    section.pages.some((page) => pathname.startsWith(page.to)),
  )

/**
 * Navigation entry of a path, for the page title in the header
 */
export const navItemOf = (pathname: string): NavItem | undefined =>
  PAGES.find((item) =>
    item.to === '/' ? pathname === '/' : pathname.startsWith(item.to),
  )
