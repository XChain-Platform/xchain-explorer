// Copyright © 2025–2026 Dankest, LLC
// Based on XChain Platform by Dankest, LLC – https://dankest.llc
//
// SPDX-License-Identifier: AGPL-3.0-or-later
//
// This file is part of XChain Platform. Licensed under the GNU Affero
// General Public License v3.0 or later; see LICENSE.md. A commercial
// license (without AGPL source-disclosure terms) is available -
// contact legal@dankest.llc.

import {
    Activity,
    Anchor,
    ArrowDownToLine,
    ArrowLeftRight,
    ArrowRightLeft,
    ArrowUpFromLine,
    BadgeCheck,
    BadgeDollarSign,
    BadgeX,
    Banknote,
    Bed,
    Blocks,
    BookOpen,
    Box,
    Cable,
    ChartCandlestick,
    ChartNoAxesCombined,
    ChartPie,
    CheckCircle2,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    ChevronsLeft,
    ChevronsRight,
    CircleDollarSign,
    CircleDot,
    CircleGauge,
    CircleOff,
    CirclePlus,
    CircleX,
    ClipboardPenLine,
    Clock3,
    Code,
    Code2,
    Coins,
    Combine,
    Contrast,
    Cpu,
    Database,
    Dices,
    DollarSign,
    Droplets,
    Eye,
    EyeOff,
    FileBadge,
    FileCheck2,
    FileCode,
    FileText,
    FileX2,
    Files,
    Flame,
    FlaskConical,
    FolderOpen,
    Gauge,
    Gavel,
    Gem,
    Gift,
    GitBranch,
    GitCompareArrows,
    GitMerge,
    GitPullRequest,
    Globe,
    Globe2,
    Hammer,
    Hand,
    HandCoins,
    Handshake,
    HelpCircle,
    History,
    House,
    Image,
    ImagePlus,
    Info,
    Landmark,
    Languages,
    Layers3,
    LayoutDashboard,
    LayoutGrid,
    Lightbulb,
    Link,
    List,
    ListChecks,
    ListOrdered,
    Lock,
    LockKeyhole,
    Mail,
    MapPin,
    Menu,
    MessageSquare,
    Monitor,
    Moon,
    MousePointerClick,
    Network,
    PackageOpen,
    Palette,
    Paperclip,
    Pencil,
    Play,
    Power,
    Printer,
    Radio,
    ReceiptText,
    Recycle,
    Repeat,
    Repeat2,
    Rocket,
    Route,
    Rows3,
    Scale,
    SearchX,
    Send,
    Server,
    ServerCog,
    Settings,
    Settings2,
    Shield,
    ShieldAlert,
    ShieldCheck,
    ShoppingCart,
    Star,
    Store,
    Sun,
    Tags,
    Timer,
    Undo2,
    Users,
    Vote,
    Wallet,
    WalletCards,
    Waves,
    Waypoints,
    Wrench,
} from 'lucide-react';
import {
    Guidance, LiveExample, Markup, Section,
} from '../kit.jsx';

export const order = 13;
export const sections = [{ id: 'icons', title: 'Icon catalog' }];

export const EXPLORER_ICONS = Object.freeze([
    ['Activity', Activity],
    ['Anchor', Anchor],
    ['ArrowDownToLine', ArrowDownToLine],
    ['ArrowLeftRight', ArrowLeftRight],
    ['ArrowRightLeft', ArrowRightLeft],
    ['ArrowUpFromLine', ArrowUpFromLine],
    ['BadgeCheck', BadgeCheck],
    ['BadgeDollarSign', BadgeDollarSign],
    ['BadgeX', BadgeX],
    ['Banknote', Banknote],
    ['Bed', Bed],
    ['Blocks', Blocks],
    ['BookOpen', BookOpen],
    ['Box', Box],
    ['Cable', Cable],
    ['ChartCandlestick', ChartCandlestick],
    ['ChartNoAxesCombined', ChartNoAxesCombined],
    ['ChartPie', ChartPie],
    ['CheckCircle2', CheckCircle2],
    ['ChevronDown', ChevronDown],
    ['ChevronLeft', ChevronLeft],
    ['ChevronRight', ChevronRight],
    ['ChevronsLeft', ChevronsLeft],
    ['ChevronsRight', ChevronsRight],
    ['CircleDollarSign', CircleDollarSign],
    ['CircleDot', CircleDot],
    ['CircleGauge', CircleGauge],
    ['CircleOff', CircleOff],
    ['CirclePlus', CirclePlus],
    ['CircleX', CircleX],
    ['ClipboardPenLine', ClipboardPenLine],
    ['Clock3', Clock3],
    ['Code', Code],
    ['Code2', Code2],
    ['Coins', Coins],
    ['Combine', Combine],
    ['Contrast', Contrast],
    ['Cpu', Cpu],
    ['Database', Database],
    ['Dices', Dices],
    ['DollarSign', DollarSign],
    ['Droplets', Droplets],
    ['Eye', Eye],
    ['EyeOff', EyeOff],
    ['FileBadge', FileBadge],
    ['FileCheck2', FileCheck2],
    ['FileCode', FileCode],
    ['FileText', FileText],
    ['FileX2', FileX2],
    ['Files', Files],
    ['Flame', Flame],
    ['FlaskConical', FlaskConical],
    ['FolderOpen', FolderOpen],
    ['Gauge', Gauge],
    ['Gavel', Gavel],
    ['Gem', Gem],
    ['Gift', Gift],
    ['GitBranch', GitBranch],
    ['GitCompareArrows', GitCompareArrows],
    ['GitMerge', GitMerge],
    ['GitPullRequest', GitPullRequest],
    ['Globe', Globe],
    ['Globe2', Globe2],
    ['Hammer', Hammer],
    ['Hand', Hand],
    ['HandCoins', HandCoins],
    ['Handshake', Handshake],
    ['HelpCircle', HelpCircle],
    ['History', History],
    ['House', House],
    ['Image', Image],
    ['ImagePlus', ImagePlus],
    ['Info', Info],
    ['Landmark', Landmark],
    ['Languages', Languages],
    ['Layers3', Layers3],
    ['LayoutDashboard', LayoutDashboard],
    ['LayoutGrid', LayoutGrid],
    ['Lightbulb', Lightbulb],
    ['Link', Link],
    ['List', List],
    ['ListChecks', ListChecks],
    ['ListOrdered', ListOrdered],
    ['Lock', Lock],
    ['LockKeyhole', LockKeyhole],
    ['Mail', Mail],
    ['MapPin', MapPin],
    ['Menu', Menu],
    ['MessageSquare', MessageSquare],
    ['Monitor', Monitor],
    ['Moon', Moon],
    ['MousePointerClick', MousePointerClick],
    ['Network', Network],
    ['PackageOpen', PackageOpen],
    ['Palette', Palette],
    ['Paperclip', Paperclip],
    ['Pencil', Pencil],
    ['Play', Play],
    ['Power', Power],
    ['Printer', Printer],
    ['Radio', Radio],
    ['ReceiptText', ReceiptText],
    ['Recycle', Recycle],
    ['Repeat', Repeat],
    ['Repeat2', Repeat2],
    ['Rocket', Rocket],
    ['Route', Route],
    ['Rows3', Rows3],
    ['Scale', Scale],
    ['SearchX', SearchX],
    ['Send', Send],
    ['Server', Server],
    ['ServerCog', ServerCog],
    ['Settings', Settings],
    ['Settings2', Settings2],
    ['Shield', Shield],
    ['ShieldAlert', ShieldAlert],
    ['ShieldCheck', ShieldCheck],
    ['ShoppingCart', ShoppingCart],
    ['Star', Star],
    ['Store', Store],
    ['Sun', Sun],
    ['Tags', Tags],
    ['Timer', Timer],
    ['Undo2', Undo2],
    ['Users', Users],
    ['Vote', Vote],
    ['Wallet', Wallet],
    ['WalletCards', WalletCards],
    ['Waves', Waves],
    ['Waypoints', Waypoints],
    ['Wrench', Wrench],
]);

function IconCatalog() {
    return (
        <div
            data-foundation-preview="icons"
            style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(132px, 1fr))',
                gap: 8,
                color: 'var(--xc-text)',
            }}
        >
            {EXPLORER_ICONS.map(([name, Icon]) => (
                <div
                    key={name}
                    data-icon-name={name}
                    style={{
                        display: 'grid',
                        justifyItems: 'center',
                        gap: 8,
                        minWidth: 0,
                        padding: 12,
                        border: '1px solid var(--xc-border)',
                        borderRadius: 8,
                        background: 'var(--xc-surface)',
                    }}
                >
                    <Icon aria-hidden="true" width={20} height={20} strokeWidth={2} />
                    <code style={{ maxWidth: '100%', overflowWrap: 'anywhere', textAlign: 'center' }}>
                        {name}
                    </code>
                </div>
            ))}
        </div>
    );
}

export default function IconsSection() {
    return (
        <Section
            id="icons"
            title="Icon catalog"
            tag="CANONICAL · Lucide"
            kicker="Every Lucide icon imported by the Explorer is labelled here by its exported name."
        >
            <Guidance
                what="The complete Lucide vocabulary used by Explorer navigation, actions, tabs, states, and data pages."
                when="Use the existing icon that most directly matches the same Explorer concept."
                whenNot="Do not add a second icon for an established concept or use an unlabeled icon for an unfamiliar action."
                sizing="The measured tab-bar-icons value is true; catalog previews are 20px while each real component owns its rendered size."
                variants="Icons use the Lucide outline at stroke width 2; state and surrounding components provide color."
                doRule="Pair icons with visible text or an accessible label in interactive controls."
                dontRule="Do not use color or the glyph alone as the only meaning."
            />
            <Markup>{'<List aria-hidden="true" width={16} height={16} />'}</Markup>
            <LiveExample label="Explorer Lucide icons" minHeight={360}>
                <IconCatalog />
            </LiveExample>
        </Section>
    );
}
