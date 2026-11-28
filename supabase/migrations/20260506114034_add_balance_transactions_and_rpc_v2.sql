/*
  # Solde utilisateur, table transactions et fonctions RPC (v2 — idempotent)

  1. Modifications
    - `profiles` : ajout colonne `balance numeric(10,2) default 0.00` si absente

  2. Nouvelle table `transactions` si absente

  3. Policies créées seulement si absentes

  4. Fonctions RPC (CREATE OR REPLACE)
    - `credit_balance(p_user_id, p_amount)`
    - `debit_balance(p_user_id, p_amount)`
*/

-- 1. Colonne balance sur profiles
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'profiles' AND column_name = 'balance'
  ) THEN
    ALTER TABLE public.profiles ADD COLUMN balance numeric(10,2) DEFAULT 0.00;
  END IF;
END $$;

-- 2. Table transactions
CREATE TABLE IF NOT EXISTS public.transactions (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                  uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  type                     text CHECK (type IN ('credit', 'debit', 'service_payment', 'pack_purchase')) NOT NULL,
  amount                   numeric(10,2) NOT NULL,
  description              text,
  status                   text CHECK (status IN ('pending', 'completed', 'failed')) DEFAULT 'completed',
  stripe_payment_intent_id text,
  created_at               timestamptz DEFAULT now()
);

-- 3. RLS
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'transactions' AND policyname = 'Users can view own transactions'
  ) THEN
    CREATE POLICY "Users can view own transactions"
      ON public.transactions FOR SELECT
      TO authenticated
      USING (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'transactions' AND policyname = 'Users can insert own transactions'
  ) THEN
    CREATE POLICY "Users can insert own transactions"
      ON public.transactions FOR INSERT
      TO authenticated
      WITH CHECK (auth.uid() = user_id);
  END IF;
END $$;

-- 4. Fonctions RPC
CREATE OR REPLACE FUNCTION public.credit_balance(p_user_id uuid, p_amount numeric)
RETURNS void AS $$
BEGIN
  UPDATE public.profiles
  SET balance = balance + p_amount
  WHERE id = p_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION public.debit_balance(p_user_id uuid, p_amount numeric)
RETURNS void AS $$
BEGIN
  IF (SELECT balance FROM public.profiles WHERE id = p_user_id) < p_amount THEN
    RAISE EXCEPTION 'Solde insuffisant';
  END IF;
  UPDATE public.profiles
  SET balance = balance - p_amount
  WHERE id = p_user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
