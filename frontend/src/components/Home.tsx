import { stripeLimit } from "../lib";
import { motion, useReducedMotion } from "motion/react";
import { useState } from "react";
import {
  ArrowUpRight,
  ArrowDown,
  Pause,
  Play,
  Recycle,
  Calculator,
} from "lucide-react";
import { Data, money, weightCharge } from "../lib";

export function Intro({ data, pickup }: { data?: Data; pickup: string }) {
  const reduce = useReducedMotion();
  const [paused, pause] = useState(false);
  return (
    <>
      <section className="intro">
        <div className="orbit">
          <motion.img
            initial={reduce ? false : { x: 18, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ duration: 0.6 }}
            src="/pickup.svg"
            alt="ReLoop waste collection truck on a neighbourhood pickup"
          />
        </div>
        <small>
          <i />
          Doorstep collection · Dhaka
        </small>
        <h1>
          Waste pickup and
          <br />
          recycling for a<br />
          <em>cleaner Dhaka</em>
        </h1>
        <p>
          Book a collection for your home or business, see the price per kilo
          before you book and track what gets recycled
        </p>
        <div className="row">
          <a className="btn" href={pickup}>
            Request Waste Pickup <ArrowUpRight size={19} />
          </a>
          <a
            href={data?.categories.length ? "#estimate" : "#materials"}
            className="btn outline"
          >
            {data?.categories.length ? "Estimate cost" : "View materials"}{" "}
            <ArrowDown size={17} />
          </a>
        </div>
        <div className="facts">
          <a href="#materials">
            {data
              ? `${data.categories.length} material ${data.categories.length === 1 ? "category" : "categories"}`
              : "Material categories"}
          </a>
          <a href="#areas">
            {data
              ? `${data.areas.length} pickup ${data.areas.length === 1 ? "area" : "areas"}`
              : "Pickup areas"}
          </a>
          <a href="/services">
            Explore Services <ArrowUpRight size={15} />
          </a>
        </div>
      </section>
      {data && data.categories.length > 0 && (
        <div className="materialStrip" data-paused={paused}>
          <div className="beltWindow">
            <div className="belt">
              {[0, 1].map((n) => (
                <div className="beltGroup" aria-hidden={n === 1} key={n}>
                  {data.categories.map((c) => (
                    <a key={c.id} tabIndex={n === 1 ? -1 : 0} href={"#" + c.id}>
                      <Recycle size={20} />
                      {c.name}
                    </a>
                  ))}
                </div>
              ))}
            </div>
          </div>
          <button
            type="button"
            aria-label={paused ? "Play categories" : "Pause categories"}
            onClick={() => pause(!paused)}
          >
            {paused ? <Play size={16} /> : <Pause size={16} />}
          </button>
        </div>
      )}
    </>
  );
}
export function Estimate({ data, pickup }: { data: Data; pickup: string }) {
  const [id, select] = useState(""),
    [kg, update] = useState("5");
  const item = data.categories.find((c) => c.id === id) ?? data.categories[0];
  if (!item) return null;
  const valid =
    Number(kg) > 0 && Number(kg) <= 10000 && /^\d+(\.\d{1,2})?$/.test(kg);
  return (
    <section className="estimate" id="estimate">
      <div>
        <small>
          <Calculator size={17} />
          Pickup calculator
        </small>
        <h2>
          What will your
          <br />
          pickup cost?
        </h2>
        <p>
          Choose a material and enter its estimated weight to preview the fee,
          which is based on the weight recorded at collection
        </p>
        <a href={pickup}>
          Book a pickup <ArrowUpRight size={18} />
        </a>
      </div>
      <div className="panel flowColumn">
        <label>
          Material
          <select value={item.id} onChange={(e) => select(e.target.value)}>
            {data.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {money(c.price)}/kg
              </option>
            ))}
          </select>
        </label>
        <label>
          Estimated weight (kg)
          <input
            type="number"
            min="0.01"
            max="10000"
            step=".01"
            value={kg}
            onChange={(e) => update(e.target.value)}
          />
        </label>
        <output aria-live="polite">
          {valid ? (
            <>
              <span>Estimated fee</span>
              <strong>
                {money(weightCharge([{ kg: Number(kg), price: item.price }]))}
              </strong>
              <small>{stripeLimit}</small>
            </>
          ) : (
            "Enter 0.01 to 10,000 kg, with up to two decimal places"
          )}
        </output>
      </div>
    </section>
  );
}
