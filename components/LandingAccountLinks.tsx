"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Props = {
  signInLabel: string;
  accountLabel: string;
  startLearningLabel: string;
  statusUnavailableLabel: string;
};

export default function LandingAccountLinks({
  signInLabel, accountLabel, startLearningLabel, statusUnavailableLabel,
}: Props) {
  const [signedIn, setSignedIn] = useState(false);
  const [statusUnavailable, setStatusUnavailable] = useState(false);

  useEffect(() => {
    if (!supabase) {
      setStatusUnavailable(true);
      return;
    }
    let active = true;
    void supabase.auth.getSession().then(({ data, error }) => {
      if (error) throw error;
      if (active) {
        setSignedIn(Boolean(data.session));
        setStatusUnavailable(false);
      }
    }).catch(error => {
      console.error("Could not check the current account for the landing page.", error);
      if (active) setStatusUnavailable(true);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) {
        setSignedIn(Boolean(session));
        setStatusUnavailable(false);
      }
    });
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  return (
    <>
      <Link className="landing-sign-in" href={signedIn ? "/profile" : "/login"}>
        {signedIn ? accountLabel : statusUnavailable ? statusUnavailableLabel : signInLabel}
      </Link>
      <Link className="btn on" href={signedIn ? "/dashboard" : "/login"}>{startLearningLabel}</Link>
    </>
  );
}
