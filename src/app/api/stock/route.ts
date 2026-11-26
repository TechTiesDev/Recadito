export const dynamic = 'force-dynamic';

import { NextResponse } from 'next/server';
import { prisma } from '@/modules/core/lib/db';
import { getOrCreateUser } from '@/modules/core/lib/auth';
import { Role } from '@prisma/client';

export async function GET(request: Request) {
  try {
    const user = await getOrCreateUser();
    if (!user || (user.role !== Role.SELLER && user.role !== Role.ADMIN)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const lowStockOnly = searchParams.get('lowStock') === 'true';

    // Fetch all products for the seller
    const products = await prisma.product.findMany({
      where: {
        sellerId: user.id,
        active: true,
      },
      include: {
        stockConfig: true,
      },
      orderBy: { name: 'asc' },
    });

    // Filter products if low stock was requested
    const filteredProducts = products.filter(product => {
      // If no stockConfig exists, assume it is NOT low stock (unlimited or not initialized)
      if (!product.stockConfig) return !lowStockOnly;
      
      if (lowStockOnly) {
        return product.stockConfig.currentStock <= product.stockConfig.minStock;
      }
      return true;
    });

    return NextResponse.json(filteredProducts);
  } catch (error) {
    console.error('Error fetching inventory:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const user = await getOrCreateUser();
    if (!user || (user.role !== Role.SELLER && user.role !== Role.ADMIN)) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { productId, currentStock, minStock } = body;

    if (!productId || typeof currentStock !== 'number' || typeof minStock !== 'number') {
      return NextResponse.json({ error: 'Missing or invalid fields' }, { status: 400 });
    }

    // Verify product belongs to this seller
    const product = await prisma.product.findUnique({
      where: { id: productId },
    });

    if (!product) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    }

    if (product.sellerId !== user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Upsert the stock config
    const updatedConfig = await prisma.stockConfig.upsert({
      where: { productId },
      update: {
        currentStock,
        minStock,
        alertSent: currentStock > minStock ? false : undefined, // reset alert if stock replenished
      },
      create: {
        productId,
        currentStock,
        minStock,
      },
    });

    return NextResponse.json(updatedConfig);
  } catch (error) {
    console.error('Error updating stock config:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
