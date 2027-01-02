import { NextRequest, NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import { getAuthenticatedSession } from "@/lib/auth/session";
import { forbiddenResponse, requireContentPermission, unauthorizedResponse } from "@/lib/auth/authorize";
import HomeSettings from "@/models/HomeSettings";
import PageContent from "@/models/PageContent";
import PublicSiteSettings from "@/models/PublicSiteSettings";
import AboutSettings from "@/models/AboutSettings";
import PlatformExperienceSettings from "@/models/PlatformExperienceSettings";
import BlogPost from "@/models/BlogPost";
import Project from "@/models/Project";
import Service from "@/models/Service";
import TeamMember from "@/models/TeamMember";
import Review from "@/models/Review";
import ProcessStep from "@/models/ProcessStep";
import JobOpening from "@/models/JobOpening";
import PublicPageContent from "@/models/PublicPageContent";
import MediaCollection from "@/models/MediaCollection";
import MediaAsset from "@/models/MediaAsset";
import ProjectTemplate from "@/models/ProjectTemplate";
import CMSLayoutTemplate from "@/models/CMSLayoutTemplate";
import FaqItem from "@/models/FaqItem";
import HelpArticle from "@/models/HelpArticle";
import StackItem from "@/models/StackItem";
import BookACallSettings from "@/models/BookACallSettings";
import AvailabilityStatus from "@/models/AvailabilityStatus";
import LaunchSettings from "@/models/LaunchSettings";

export const dynamic = "force-dynamic";
type CatalogModel = { model: { find: (filter?: unknown) => { sort: (value: unknown) => { limit: (n: number) => { lean: () => Promise<Record<string,unknown>[]> } } }; findOne: (filter?: unknown) => { lean: () => Promise<Record<string,unknown>|null> } }; singleton?: boolean; translations?: boolean; entityKeyField?: string; filter?: Record<string,unknown> };
const models: Record<string,CatalogModel> = {
  homepageSettings:{model:HomeSettings as unknown as CatalogModel["model"],singleton:true},
  globalBranding:{model:PublicSiteSettings as unknown as CatalogModel["model"],singleton:true},
  header:{model:PublicSiteSettings as unknown as CatalogModel["model"],singleton:true},
  footer:{model:PublicSiteSettings as unknown as CatalogModel["model"],singleton:true},
  navigation:{model:PublicSiteSettings as unknown as CatalogModel["model"],singleton:true},
  seoSettings:{model:PublicSiteSettings as unknown as CatalogModel["model"],singleton:true},
  contactSettings:{model:PublicSiteSettings as unknown as CatalogModel["model"],singleton:true},
  bookingSettings:{model:BookACallSettings as unknown as CatalogModel["model"],singleton:true},
  themeSettings:{model:PlatformExperienceSettings as unknown as CatalogModel["model"],singleton:true},
  aboutSettings:{model:AboutSettings as unknown as CatalogModel["model"],singleton:true},
  availabilitySettings:{model:AvailabilityStatus as unknown as CatalogModel["model"],singleton:true},
  launchSettings:{model:LaunchSettings as unknown as CatalogModel["model"],singleton:true},
  blogPost:{model:BlogPost as unknown as CatalogModel["model"],filter:{},translations:true},
  homepageSettingsTranslation:{model:HomeSettings as unknown as CatalogModel["model"],singleton:true,translations:true},
  blogPostTranslation:{model:BlogPost as unknown as CatalogModel["model"],translations:true},
  caseStudy:{model:Project as unknown as CatalogModel["model"],translations:true},
  caseStudyTranslation:{model:Project as unknown as CatalogModel["model"],translations:true},
  service:{model:Service as unknown as CatalogModel["model"],translations:true},
  serviceTranslation:{model:Service as unknown as CatalogModel["model"],translations:true},
  teamMember:{model:TeamMember as unknown as CatalogModel["model"],translations:true},
  teamMemberTranslation:{model:TeamMember as unknown as CatalogModel["model"],translations:true},
  testimonial:{model:Review as unknown as CatalogModel["model"],translations:true},
  testimonialTranslation:{model:Review as unknown as CatalogModel["model"],translations:true},
  processStep:{model:ProcessStep as unknown as CatalogModel["model"],translations:true},
  processStepTranslation:{model:ProcessStep as unknown as CatalogModel["model"],translations:true},
  aboutSettingsTranslation:{model:AboutSettings as unknown as CatalogModel["model"],singleton:true,translations:true},
  page:{model:PageContent as unknown as CatalogModel["model"],entityKeyField:"type"},
  pageTranslation:{model:PageContent as unknown as CatalogModel["model"],translations:true},
  jobOpening:{model:JobOpening as unknown as CatalogModel["model"]},
  jobOpeningTranslation:{model:JobOpening as unknown as CatalogModel["model"],translations:true},
  customPageSection:{model:PublicPageContent as unknown as CatalogModel["model"]},
  mediaCollection:{model:MediaCollection as unknown as CatalogModel["model"]},
  mediaAsset:{model:MediaAsset as unknown as CatalogModel["model"]},
  cmsTemplate:{model:CMSLayoutTemplate as unknown as CatalogModel["model"]},
  projectWorkflowTemplate:{model:ProjectTemplate as unknown as CatalogModel["model"]},
  faqItem:{model:FaqItem as unknown as CatalogModel["model"]},
  faqItemTranslation:{model:FaqItem as unknown as CatalogModel["model"],translations:true},
  helpArticle:{model:HelpArticle as unknown as CatalogModel["model"]},
  helpArticleTranslation:{model:HelpArticle as unknown as CatalogModel["model"],translations:true},
  stackItem:{model:StackItem as unknown as CatalogModel["model"]},
  stackItemTranslation:{model:StackItem as unknown as CatalogModel["model"],translations:true},
};
function labelOf(item:Record<string,unknown>,id:string){return String(item.name||item.title||item.label||item.slug||item.publicId||item.key||id);}
export async function GET(request:NextRequest){
 const session=await getAuthenticatedSession(request);if(!session)return unauthorizedResponse();
 if(!requireContentPermission(session,"pageContent","edit"))return forbiddenResponse("CMS resource catalogue access is not permitted.");
 const entityType=request.nextUrl.searchParams.get("entityType")||"";const config=models[entityType];
 if(!config)return NextResponse.json({status:"error",message:"Unknown CMS resource type."},{status:400});
 await connectToDatabase();
 if(config.singleton&&!entityType.endsWith("Translation"))return NextResponse.json({status:"ok",items:[{id:"global",label:"Global settings"}]});
 const rows=await config.model.find(config.filter||{}).sort({updatedAt:-1}).limit(200).lean();
 const items=rows.flatMap((row)=>{
  const id=String(row._id||"");
  if(entityType.endsWith("Translation")){
   const translations=row.translations&&typeof row.translations==="object"?row.translations as Record<string,unknown>|Map<string,unknown>:{};
   const languages=translations instanceof Map?Array.from(translations.keys()):Object.keys(translations);
   return languages.map(language=>({id:id+":"+language,label:labelOf(row,id)+" — "+language}));
  }
  const itemId=config.entityKeyField?String(row[config.entityKeyField]||""):id;
  return itemId?[{id:itemId,label:labelOf(row,itemId)}]:[];
 });
 return NextResponse.json({status:"ok",items},{headers:{"Cache-Control":"no-store, max-age=0"}});
}
