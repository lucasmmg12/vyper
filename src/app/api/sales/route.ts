
import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { verifyToken, COOKIE_NAME, getRestrictedBranch } from '@/lib/auth';

async function getSessionUser(request: Request) {
    try {
        const cookieHeader = request.headers.get('cookie') || '';
        const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${COOKIE_NAME}=([^;]+)`));
        const token = match ? decodeURIComponent(match[1]) : null;
        return token ? await verifyToken(token) : null;
    } catch {
        return null;
    }
}

export async function POST(request: Request) {
    try {
        const user = await getSessionUser(request);
        const restrictedBranch = getRestrictedBranch(user?.email);
        const body = await request.json();
        const data = Array.isArray(body) ? body : [body];

        const inserts = data.map((item: any) => ({
            date: item.date || new Date().toISOString(),
            observations: item.observations,
            amount: parseFloat(item.amount),
            branch: restrictedBranch ?? item.branch,
            month_number: item.month_number ? parseInt(item.month_number) : new Date().getMonth() + 1,
            legacy_id: item.id_ingreso?.toString() // Optional mapping from excel
        }));

        const { data: result, error } = await supabase
            .from('sales')
            .insert(inserts)
            .select();

        if (error) {
            console.error('Error recording sale:', error);
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        return NextResponse.json({ success: true, count: result.length, data: result });
    } catch (error) {
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}

export async function GET(request: Request) {
    const user = await getSessionUser(request);
    const restrictedBranch = getRestrictedBranch(user?.email);
    const { searchParams } = new URL(request.url);
    const limit = searchParams.get('limit');

    let query = supabase
        .from('sales')
        .select('*')
        .order('date', { ascending: false });

    if (restrictedBranch) {
        query = query.eq('branch', restrictedBranch);
    }

    if (limit) {
        query = query.limit(parseInt(limit));
    }

    const { data, error } = await query;

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ sales: data });
}

export async function DELETE(request: Request) {
    const user = await getSessionUser(request);
    const restrictedBranch = getRestrictedBranch(user?.email);
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) return NextResponse.json({ error: 'ID required' }, { status: 400 });

    let query = supabase
        .from('sales')
        .delete()
        .eq('id', id);

    if (restrictedBranch) {
        query = query.eq('branch', restrictedBranch);
    }

    const { error } = await query;

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ success: true });
}

export async function PUT(request: Request) {
    try {
        const user = await getSessionUser(request);
        const restrictedBranch = getRestrictedBranch(user?.email);
        const body = await request.json();
        const { id, ...updates } = body;

        if (!id) return NextResponse.json({ error: 'ID required' }, { status: 400 });

        if (restrictedBranch) {
            updates.branch = restrictedBranch;
        }

        let query = supabase
            .from('sales')
            .update(updates)
            .eq('id', id);

        if (restrictedBranch) {
            query = query.eq('branch', restrictedBranch);
        }

        const { data, error } = await query.select();

        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        return NextResponse.json({ success: true, data });
    } catch (error) {
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}
