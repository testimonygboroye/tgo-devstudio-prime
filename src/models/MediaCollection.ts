import { Schema, model, models, type Model, type Document } from "mongoose";
import { cmsVersionPlugin } from "@/lib/cms/cmsVersionPlugin";
export type MediaCollectionKey = "launch" | "permanent" | "advertisement" | "partner";
export interface IMediaCollection extends Document {
  key: MediaCollectionKey; name: string; enabled: boolean; placement: string; items: Array<{url:string;publicId:string;kind:"image"|"video";alt:string;durationSeconds:number;videoCutoffSeconds:number;repeatCount:number;order:number;focalX:number;focalY:number}>;
  startsAt?:Date|null; endsAt?:Date|null; priority:number; advertiser:string; approved:boolean; destinationUrl:string; campaignDescription:string; ctaLabel:string; campaignType:"tgo"|"external"; frequencyCapPerDay:number; maxPerPageView:number; deviceTarget:"all"|"mobile"|"desktop"; createdAt:Date; updatedAt:Date;
}
const itemSchema=new Schema({url:{type:String,required:true},publicId:{type:String,default:""},kind:{type:String,enum:["image","video"],required:true},alt:{type:String,default:"",maxlength:180},durationSeconds:{type:Number,default:8,min:1,max:86400},videoCutoffSeconds:{type:Number,default:0,min:0,max:86400},repeatCount:{type:Number,default:1,min:1,max:100},order:{type:Number,default:0},focalX:{type:Number,default:50,min:0,max:100},focalY:{type:Number,default:50,min:0,max:100}},{_id:true});
const schema=new Schema<IMediaCollection>({key:{type:String,enum:["launch","permanent","advertisement","partner"],required:true},name:{type:String,required:true,trim:true,maxlength:140},enabled:{type:Boolean,default:false,index:true},placement:{type:String,default:"homepage-after-media",index:true},items:{type:[itemSchema],default:[]},startsAt:{type:Date,default:null},endsAt:{type:Date,default:null},priority:{type:Number,default:0},advertiser:{type:String,default:"TGO DevStudio"},approved:{type:Boolean,default:false},destinationUrl:{type:String,default:"",maxlength:1000},campaignDescription:{type:String,default:"",maxlength:400},ctaLabel:{type:String,default:"Learn more",maxlength:40},campaignType:{type:String,enum:["tgo","external"],default:"tgo"},frequencyCapPerDay:{type:Number,default:2,min:1,max:20},maxPerPageView:{type:Number,default:1,min:1,max:5},deviceTarget:{type:String,enum:["all","mobile","desktop"],default:"all"}},{timestamps:true});
schema.index({key:1,enabled:1,priority:-1});
schema.index({key:1},{unique:true,partialFilterExpression:{$or:[{key:"launch"},{key:"permanent"}]}});
schema.plugin(cmsVersionPlugin, { entityType: "mediaCollection", singleton: false });
const MediaCollection:Model<IMediaCollection>=models.MediaCollection||model<IMediaCollection>("MediaCollection",schema);
export default MediaCollection;
