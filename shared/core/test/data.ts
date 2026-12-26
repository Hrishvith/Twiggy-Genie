/** The real dataset, validated, for tests that check rules against actual rows. */
import { z } from "zod";
import dishesJson from "../../../data/dishes.json";
import restaurantsJson from "../../../data/restaurants.json";
import { dishRow, restaurantRow } from "../src";

export const restaurants = z.array(restaurantRow).parse(restaurantsJson);
export const dishes = z.array(dishRow).parse(dishesJson);
